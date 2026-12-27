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
    // 文字が読めなくても、ならんだ金額が「小計＋税＝合計」になっていれば合計とみなす
    const col = lines.map(l => amounts(l).slice(-1)[0]).filter(Boolean);
    let byTax = null;
    for (let i = 0; i + 2 < col.length; i++) {
      const [a, b, c] = col.slice(i, i + 3);
      if (a + b === c && b >= Math.floor(a * .07) && b <= Math.ceil(a * .11)) byTax = c;
    }
    const skip = /預|釣|つり|電話|TEL|ポイント|残高|番号|No|\d[-\/:]\d|年|登録/i;
    const others = [...new Set(lines.filter(l => !skip.test(l)).flatMap(l => /[¥\\]\d|\d円/.test(l) ? amounts(l) : []))].sort((a, b) => b - a);
    // 「合計」と「預り−お釣り」が食いちがうときは、決めつけずに選んでもらう
    const total = sum && byCash && sum !== byCash ? (byTax === sum || byTax === byCash ? byTax : null) : sum || byCash || byTax;
    return { total: total || null, others: [...new Set([sum, byCash, ...others])].filter(n => n && n !== total).slice(0, 4) };
  }

  const loadImage = url => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(Error('image')); i.src = url; });
  // 影や照明のむらを消して、文字だけを濃くする。turn は90度単位の回転
  function prepare(img, max, { flat = true, turn = 0 } = {}) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
    const c = document.createElement('canvas');
    c.width = turn % 2 ? h : w; c.height = turn % 2 ? w : h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.translate(c.width / 2, c.height / 2); g.rotate(turn * Math.PI / 2);
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!flat) return c;
    // 小さく縮めて広げ直したもの = まわりの明るさ
    const s = document.createElement('canvas');
    s.width = Math.max(1, Math.round(c.width / 40)); s.height = Math.max(1, Math.round(c.height / 40));
    const sg = s.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, s.width, s.height);
    const b = document.createElement('canvas'); b.width = c.width; b.height = c.height;
    const bg = b.getContext('2d', { willReadFrequently: true }); bg.imageSmoothingQuality = 'high'; bg.drawImage(s, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data, q = bg.getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < p.length; i += 4) {
      const v = (p[i] * 3 + p[i + 1] * 6 + p[i + 2]) / (q[i] * 3 + q[i + 1] * 6 + q[i + 2] + 1);
      p[i] = p[i + 1] = p[i + 2] = Math.max(0, Math.min(255, (v - .5) / .45 * 255));
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  const script = src => new Promise((ok, ng) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); ng(Error('load')); }; document.head.append(s);
  });
  // うまく読めるまで、条件を変えて順にためす
  const PASSES = [
    { max: 2200, psm: '6' },
    { max: 3000, psm: '4' },
    { max: 2200, psm: '6', flat: false },
    { max: 2200, psm: '6', turn: 1 },
    { max: 2200, psm: '6', turn: 3 },
  ];
  async function read(file) {
    const url = URL.createObjectURL(file);
    let worker, timer, stop = false;
    const seen = [], texts = [];
    const job = (async () => {
      const img = await loadImage(url);
      if (!root.Tesseract) await script('ocr/tesseract.min.js');
      const at = f => new URL('ocr/' + f, location.href).href;
      worker = await Tesseract.createWorker('jpn', 1, { workerPath: at('worker.min.js'), workerBlobURL: false, corePath: at('tesseract-core-simd-lstm.wasm.js'), langPath: at('').replace(/\/$/, ''), cacheMethod: 'none' });
      if (stop) return worker.terminate();
      for (const p of PASSES) {
        // 金額が見えているなら向きは合っているので、回転はためさない
        if (stop || (p.turn && seen.length >= 2)) break;
        await worker.setParameters({ tessedit_pageseg_mode: p.psm, preserve_interword_spaces: '1' });
        const { text } = (await worker.recognize(prepare(img, p.max, p))).data;
        texts.push(text);
        const r = findTotal(text);
        seen.push(...r.others);
        if (r.total) return r;
      }
    })();
    try {
      const r = await Promise.race([job, new Promise((_, ng) => { timer = setTimeout(() => ng(Error('timeout')), 90000); })]);
      return { ...(r || { total: null, others: [...new Set(seen)].slice(0, 4) }), text: texts.join('\n----\n') };
    } catch (e) {
      if (e?.message === 'timeout' && seen.length) return { total: null, others: [...new Set(seen)].slice(0, 4), text: texts.join('\n----\n') };
      throw e;
    } finally { stop = true; clearTimeout(timer); worker?.terminate(); URL.revokeObjectURL(url); }
  }
  root.Receipt = { findTotal, read };
})(globalThis);
