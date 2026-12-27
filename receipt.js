// レシートの写真 → 文字 → 合計金額。写真は端末の外に出さず、保存もしない
(function (root) {
  const clean = s => s.normalize('NFKC').replace(/[\s_|]/g, '').replace(/(\d)[.,、](?=\d{3}(?!\d))/g, '$1');
  const OK = n => n > 0 && n < 1000000;
  function amounts(s) {
    s = s.replace(/\d+[点個コ]/g, '');
    const marked = [...s.matchAll(/[¥\\](\d+)|(\d+)円/g)].map(m => +(m[1] || m[2])).filter(OK);
    return marked.length ? marked : (s.match(/\d+/g) || []).map(Number).filter(OK).slice(-1);
  }
  // total: 合計と思われる金額（自信がなければ null） / others: ほかの候補
  function findTotal(text) {
    const lines = text.split('\n').map(clean).filter(Boolean);
    const after = re => {
      for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(re);
        if (!m) continue;
        const rest = lines[i].slice(m.index + m[0].length);
        const a = amounts(rest);
        if (a.length) return a[0];
        const next = lines[i + 1] || '';
        if (!/\d/.test(rest) && /^[¥\\]?\d+円?$/.test(next)) return amounts(next)[0] || null;
      }
      return null;
    };
    const paid = after(/お?預か?り?(合計|金額?)?/), change = after(/お?(釣り?|つり)/);
    const byCash = paid && change && paid > change ? paid - change : null;
    const sum = after(/(?<!小|点数|税|対象)合計(金額)?/) ?? after(/(税込|総)合計|お?買上(げ)?(金額|計)|ご?請求(金)?額|お?支払い?(金額|合計)/);
    const skip = /預|釣|つり|電話|TEL|ポイント|残高|番号|No|\d[-\/:]\d|年|登録/i;
    const others = [...new Set(lines.filter(l => !skip.test(l)).flatMap(l => /[¥\\]\d|\d円/.test(l) ? amounts(l) : []))].sort((a, b) => b - a);
    // 「合計」と「預り−お釣り」が食いちがうときは、決めつけずに選んでもらう
    const total = sum && byCash && sum !== byCash ? null : sum || byCash;
    return { total: total || null, others: [...new Set([sum, byCash, ...others])].filter(n => n && n !== total).slice(0, 4) };
  }

  async function toCanvas(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const k = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally { URL.revokeObjectURL(url); }
  }
  const script = src => new Promise((ok, ng) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ng(Error('load')); }; document.head.append(s);
  });
  async function read(file) {
    const canvas = await toCanvas(file);
    if (!root.Tesseract) await script('ocr/tesseract.min.js');
    const at = f => new URL('ocr/' + f, location.href).href;
    let worker, timer;
    const job = (async () => {
      worker = await Tesseract.createWorker('jpn', 1, { workerPath: at('worker.min.js'), workerBlobURL: false, corePath: at('tesseract-core-simd-lstm.wasm.js'), langPath: at('').replace(/\/$/, ''), cacheMethod: 'none' });
      await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      return (await worker.recognize(canvas)).data.text;
    })();
    try {
      const text = await Promise.race([job, new Promise((_, ng) => { timer = setTimeout(() => ng(Error('timeout')), 90000); })]);
      return { ...findTotal(text), text };
    } finally { clearTimeout(timer); worker?.terminate(); }
  }
  root.Receipt = { findTotal, read };
})(globalThis);
