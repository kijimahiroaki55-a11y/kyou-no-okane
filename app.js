const L = Logic, KEY = 'kyou-no-okane', $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// {漢字|かんじ} → ふりがな付き。利用者が入力した文字は esc だけを通す
const j = s => s.replace(/\{([^|{}]+)\|([^}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>');
const yen = n => Number(n).toLocaleString('ja-JP') + '円';
const md = s => { const d = L.parse(s); return `${d.getMonth() + 1}月${d.getDate()}日`; };
const blank = () => ({ v: 1, ready: false, balance: 0, payday: '', bills: [], log: [], furi: true, big: false, helper: { name: '', tel: '' }, area: { pref: '', city: '' }, checked: L.today() });

let S = load(), undoState = null, toastTimer;
let V = { name: S.ready ? 'home' : 'welcome' };

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    const d = raw && JSON.parse(raw);
    if (d && Array.isArray(d.log) && Array.isArray(d.bills)) return { ...blank(), ...d };
  } catch { }
  if (raw) try { localStorage.setItem(KEY + '-broken', raw); } catch { }
  return blank();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { return false; }
}
// 変更は必ずここを通す。直前の状態を残して「もどす」を可能にする
function change(msg, fn) {
  const before = JSON.stringify(S);
  fn();
  if (!save()) return toast('ほぞんが できませんでした。ブラウザの せっていを みてね', false);
  if (msg) { undoState = before; toast(msg, true); }
}
function toast(msg, undo) {
  clearTimeout(toastTimer);
  $('#toast').innerHTML = `<div><span>${esc(msg)}</span>${undo ? '<button class="small" data-a="undo">もどす</button>' : ''}</div>`;
  toastTimer = setTimeout(() => { $('#toast').innerHTML = ''; }, 8000);
}
const btn = (a, label, cls = '', arg = '', extra = '') => `<button class="${cls}" data-a="${a}" data-v="${esc(arg)}" ${extra}>${j(label)}</button>`;
const pressed = b => `aria-pressed="${!!b}"`;
const tab = n => `<nav aria-label="メニュー">${[['home', 'きょう'], ['bills', 'はらう'], ['help', 'こまった']].map(([k, t]) => btn('go', t, '', k, k === n ? 'aria-current="page"' : '')).join('')}</nav>`;
const back = (to = 'home') => btn('go', '← もどる', 'small', to);

function pad() {
  const n = V.amount || '';
  return `<div class="amount" aria-live="polite">${yen(n || 0)}</div>
  <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '00', 0].map(k => btn('key', String(k), '', k)).join('')}${btn('key', 'けす', '', 'x', 'style="font-size:1rem"')}</div>`;
}
function datePick() {
  const t = L.today(), q = [['1{週間後|しゅうかんご}', L.addDays(t, 7)], ['2{週間後|しゅうかんご}', L.addDays(t, 14)], ['1か{月後|げつご}', L.addMonth(t)]];
  const chips = `<p class="sub">${j('わからない ときは、だいたいで いいよ。')}</p><div class="chips">${q.map(([l, d]) => btn('date', l, '', d, pressed(V.date === d))).join('')}</div>`;
  if (V.date && !V.cal) return `<div class="card"><div class="row"><b>${dayName(V.date)}</b>${btn('cal', 'かえる', 'small', V.date.slice(0, 7))}</div></div>${chips}`;
  const ym = V.cal || t.slice(0, 7), first = L.parse(ym + '-01');
  const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const move = k => { const d = new Date(first.getFullYear(), first.getMonth() + k, 1, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  return `<div class="card"><div class="top">${btn('cal', '←', 'small', move(-1), `aria-label="まえの月" ${ym <= t.slice(0, 7) ? 'disabled' : ''}`)}<b aria-live="polite">${first.getFullYear()}年 ${first.getMonth() + 1}月</b>${btn('cal', '→', 'small', move(1), 'aria-label="つぎの月"')}</div>
    <div class="days">${[...'日月火水木金土'].map(w => `<span class="sub">${w}</span>`).join('')}${'<span></span>'.repeat(first.getDay())}${Array.from({ length: n }, (_, i) => { const d = `${ym}-${String(i + 1).padStart(2, '0')}`; return btn('date', String(i + 1), '', d, `${pressed(V.date === d)} ${d <= t ? 'disabled' : ''}`); }).join('')}</div></div>${chips}`;
}
const dayName = s => `${md(s)}（${'日月火水木金土'[L.parse(s).getDay()]}）`;
const CATS = ['ごはん', 'ひようひん', 'のりもの', 'たのしみ', 'そのほか'];
const PRESET = ['家賃', 'スマホ', '電気', 'ガス', '水道'];
const PFURI = { 家賃: '{家賃|やちん}', 電気: '{電気|でんき}', 水道: '{水道|すいどう}' };
const billName = n => PFURI[n] ? j(PFURI[n]) : esc(n);

const HELP = {
  short: ['お{金|かね}が たりない', ['{食|た}べものが ない ときも、{今日|きょう} {相談|そうだん}して だいじょうぶ。', '{市役所|しやくしょ}や {区役所|くやくしょ}に {電話|でんわ}か、{行|い}ってみる。', '「{生活|せいかつ}の お{金|かね}に こまっています」と {言|い}う。'], ['yori'], 'すぐ かりられる と いう SNSの {広告|こうこく}には、{連絡|れんらく}しないでね。'],
  bill: ['{知|し}らない {請求|せいきゅう}が きた', ['まだ {払|はら}わない。', 'メールや SMSの リンクを {押|お}さない。', '{画面|がめん}や {紙|かみ}を のこして、188に {電話|でんわ}する。'], ['188']],
  lend: ['「お{金|かね}を かして」と {言|い}われた', ['その {場|ば}で {決|き}めなくて いい。', '「{相談|そうだん}してから {返事|へんじ}するね」と {言|い}う。', '{通帳|つうちょう}・カード・スマホの {契約|けいやく}は、{人|ひと}に わたさない。', 'こわい ときは {警察|けいさつ}に {相談|そうだん}する。'], ['9110']],
  job: ['「かんたんに もうかる」と {言|い}われた', ['{返事|へんじ}を しない。お{金|かね}も {送|おく}らない。', '{身分証|みぶんしょう}の {写真|しゃしん}を {送|おく}らない。', 'もう {送|おく}って しまっても、{相談|そうだん}して だいじょうぶ。'], ['9110', '188'], '{今|いま} あぶない ときは 110に {電話|でんわ}してね。'],
  late: ['{払|はら}うのが おくれそう', ['{払|はら}う {日|ひ}の {前|まえ}に、{相手|あいて}に {電話|でんわ}する。', '「{払|はら}うのが おくれそうです。{相談|そうだん}できますか」と {言|い}う。', '{家賃|やちん}が むずかしい ときは、{市役所|しやくしょ}にも {相談|そうだん}する。'], ['yori']],
};
const TEL = {
  yori: ['0120279338', 'よりそいホットライン', '0120-279-338 ・ むりょう ・ 24{時間|じかん}'],
  188: ['188', '{消費者|しょうひしゃ}ホットライン', '188 ・ {買|か}いものや {契約|けいやく}の こまりごと'],
  9110: ['#9110', '{警察|けいさつ}の {相談|そうだん}', '#9110 ・ {急|いそ}がない {相談|そうだん}'],
};
const telBtn = k => `<a class="btn" href="tel:${encodeURIComponent(TEL[k][0])}"><b>${j(TEL[k][1])}</b><br><span class="sub">${j(TEL[k][2])}</span></a>`;
function helperBtn() {
  const tel = S.helper.tel.replace(/[^\d+#]/g, '');
  return tel ? `<a class="btn main" href="tel:${encodeURIComponent(tel)}">${esc(S.helper.name || 'そうだんする人')}に ${j('{電話|でんわ}')}</a>` : '';
}
const PREFS = L.PREFS;
const ext = (url, label) => `<a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
function officeBox(from) {
  const title = `<h2>${j('{役所|やくしょ}を さがす')}</h2>`;
  if (!S.area.city) return `${title}${btn('go', '{近|ちか}くの {役所|やくしょ}を さがす', 'main', 'area:' + from)}`;
  const o = L.office(S.area);
  return `${title}<div class="stack">${ext(o.web, `<b>${esc(S.area.city)}の ${j('{相談|そうだん}ページを さがす')}</b>`)}${ext(o.map, j('{役所|やくしょ}の {地図|ちず}と {電話|でんわ}を {見|み}る'))}${btn('go', '{住|す}んでいる {所|ところ}を かえる', 'link', 'area:' + from)}</div>
    <p class="sub">${j('Googleが ひらきます。「スポンサー」と {書|か}いて ある ものは {広告|こうこく}なので、{押|お}さないでね。')}</p>`;
}
// 支援の画面の部品。SA は質問の答え（保存しない。画面をもどっても のこす）
const SH = Shien;
let SA = {};
const kindTag = k => `<span class="kind">${SH.KINDS[k][0]} ${j(SH.KINDS[k][1])}</span>`;
const gsearch = q => 'https://www.google.com/search?q=' + encodeURIComponent(q);
const adNote = `<p class="sub">${j('Googleが ひらきます。「スポンサー」と {書|か}いて ある ものは {広告|こうこく}なので、{押|お}さないでね。')}</p>`;
function shienGroups(list) {
  const groups = {};
  for (const s of list) (groups[s.level === 'chiiki' ? 'chiiki' : s.kind] ||= []).push(s);
  return Object.entries(groups).map(([g, items]) => `<h2>${g === 'chiiki' ? j('{住|す}んでいる {地域|ちいき}') : `${SH.KINDS[g][0]} ${j(SH.KINDS[g][1])}`}</h2>${g === 'chiiki' ? '' : `<p class="sub">${j(SH.KINDS[g][2])}</p>`}
    <div class="stack">${items.map(s => btn('shiend', `<b>${s.name}</b><br><span class="sub">${SH.LEVELS[s.level]}</span>`, '', s.id)).join('')}</div>`).join('');
}
function shienLink(s) {
  const from = 'area:s:' + s.id, setArea = label => btn('go', label, 'main', from);
  if (s.link === 'office') return officeBox('s:' + s.id);
  const search = (place, label) => `<div class="stack">${ext(gsearch(`${place} ${s.q}`), `<b>${esc(place)}の ${j('{案内|あんない}を さがす')}</b>`)}${btn('go', label, 'link', from)}</div>${adNote}`;
  if (s.link === 'pref') {
    const { pref } = S.area, tokyo = ext(s.src, `<b>${j('{東京都|とうきょうと}の {公式|こうしき}ページを {見|み}る')}</b>`);
    if (pref === '東京都') return tokyo;
    return `${tokyo}<h2>${j('{東京|とうきょう}いがいの {人|ひと}')}</h2><p>${j('{金額|きんがく}や {条件|じょうけん}が ちがう ことが あります。')}</p>${pref ? search(pref, '{住|す}んでいる {所|ところ}を かえる') : btn('go', '{住|す}んでいる {所|ところ}を {入|い}れる', '', from)}`;
  }
  if (s.link === 'local') return S.area.pref ? search(`${S.area.pref} ${S.area.city}`, '{住|す}んでいる {所|ところ}を かえる') : setArea('{住|す}んでいる {所|ところ}を {入|い}れる');
  return ext(s.link, j('{公式|こうしき}ページを {見|み}る'));
}
function shareText() {
  const r = L.summary(S);
  return `【お金のようす】${md(L.today())}\nいまのお金：${yen(S.balance)}\nつぎにお金が入る日：${md(S.payday)}\nそれまでに払うお金：${yen(r.keep)}\n` + (r.short ? `${yen(r.short)} 足りなさそうです。相談したいです。` : `1日に使えるお金：だいたい${yen(r.budget)}`);
}

function receiptBox() {
  if (V.busy) return `<div class="card" role="status"><p>${j('{写真|しゃしん}を {読|よ}んで います。すこし まってね。')}</p>${btn('photocancel', 'やめる', 'small')}</div>`;
  const chips = V.cands?.length ? `<div class="chips">${V.cands.map(n => btn('cand', yen(n), '', n, pressed(+V.amount === n))).join('')}</div>` : '';
  const msg = V.photo && { pick: '{合計|ごうけい}は いくら？ ここに なければ、すうじで {入|い}れてね。', none: 'うまく {読|よ}めなかったよ。{下|した}の すうじで {入|い}れてね。', error: '{読|よ}みとりが うごかなかったよ。ネットに つながっているか みてね。{下|した}の すうじでも {入|い}れられるよ。' }[V.photo];
  return `${msg ? `<div class="card note" role="status"><p>${j(msg)}</p>${chips}<details class="sub"><summary>${j('うまく いかない とき（しらべる {人|ひと}{用|よう}）')}</summary><pre>${esc(V.raw || 'なし')}</pre></details></div>` : ''}<label class="btn file">${j(msg ? 'もういちど レシートを とる' : 'レシートを カメラで とる')}<input type="file" accept="image/*" capture="environment" data-c="photo"></label><label class="btn link file">${j('ある {写真|しゃしん}から えらぶ')}<input type="file" accept="image/*" data-c="photo"></label>`;
}
async function readPhoto(file) {
  if (location.protocol === 'file:') return toast('「はじめる.command」から ひらくと、写真が つかえます', false);
  const view = V;
  const token = view.token = {};
  Object.assign(view, { busy: true, photo: '', cands: [] }); render();
  let r = { total: null, others: [] }, failed = '';
  try { r = await Receipt.read(file); } catch (e) { failed = String(e?.message || e); }
  // 読んでいる間に画面を移ったり、やめたりしたら何もしない
  if (V !== view || view.token !== token) return;
  view.busy = false; view.cands = r.others;
  if (r.total) { view.amount = String(r.total); view.prefill = true; view.cands = [r.total, ...r.others]; }
  view.photo = failed ? 'error' : r.total ? 'ok' : r.others.length ? 'pick' : 'none';
  view.raw = failed || r.text;
  render(true);
}

const VIEWS = {
  welcome: () => `<h1>きょう つかえる お${j('{金|かね}')}が わかる アプリ</h1>
    <p>${j('{聞|き}くことは 3つだけ。だいたいで いいよ。')}</p>
    <p>${j('あとから いつでも なおせます。')}</p>
    <p class="card">${j('{入|い}れた ことは、この スマホの {中|なか}だけに のこります。ほかの {人|ひと}には {送|おく}られません。')}</p>
    ${btn('setup', 'はじめる', 'main')}`,
  s1: () => `<p class="sub">1 / 3</p><h1>${j('{今|いま}、お{金|かね}は いくら ある？')}</h1><p class="sub">${j('さいふと {銀行|ぎんこう}を あわせて、だいたいで。')}</p>${pad()}${btn('s1ok', 'つぎへ', 'main', '', V.amount ? '' : 'disabled')}`,
  s2: () => `<p class="sub">2 / 3</p><h1>${j('つぎに お{金|かね}が {入|はい}るのは いつ？')}</h1><p class="sub">${j('{給料日|きゅうりょうび}など')}</p>${datePick()}${btn('s2ok', 'つぎへ', 'main', '', V.date ? '' : 'disabled')}`,
  s3: () => `<p class="sub">3 / 3</p><h1>${j('{毎月|まいつき} {払|はら}う ものは ある？')}</h1><p class="sub">${j('わかる ものだけで いいよ。あとでも たせます。')}</p>${billPicker()}
    ${S.bills.length ? `<div class="card">${S.bills.map(b => `<div class="row"><div><b>${billName(b.name)}</b></div>${yen(b.amount)}</div>`).join('')}</div>` : ''}
    ${btn('finish', S.bills.length ? 'できた' : 'あとで {入|い}れる', 'main')}`,
  home() {
    const r = L.summary(S), t = L.today();
    const soon = [...S.bills].sort((a, b) => a.due < b.due ? -1 : 1)[0];
    const last = S.log.reduce((m, l) => l.date > m ? l.date : m, S.checked);
    const mine = S.log.filter(l => l.date === t && l.type === 'spend').reverse();
    const main = r.isPayday
      ? `<div class="today"><h1>${j('お{金|かね}の {日|ひ}だよ。{入|はい}った？')}</h1><div class="stack">${btn('go', '{入|はい}った', 'main', 'income')}${btn('go', 'まだ', '', 'wait')}</div></div>`
      : `<div class="today"><h1>${j('きょう つかえる お{金|かね}')}</h1><div class="yen ${r.left >= 100000 ? 'l6' : ''}">${r.left.toLocaleString('ja-JP')}<small>円</small></div>
        <div class="bar" aria-hidden="true"><i style="width:${r.budget ? Math.round(r.left / r.budget * 100) : 0}%"></i></div>
        <p class="sub">${j(`つぎの お{金|かね}の {日|ひ}まで あと ${r.days}{日|にち}`)}</p></div>`;
    return `<div class="top"><p>${md(t)}</p>${btn('go', 'せってい', 'small', 'settings')}</div>${main}
      ${btn('go', 'つかった', r.isPayday ? '' : 'main', 'spend')}
      ${r.short ? `<div class="card note"><p>${j(`つぎの お{金|かね}の {日|ひ}まで、<b>${yen(r.short)}</b> たりない かも。{早|はや}めに {相談|そうだん}すれば だいじょうぶ。`)}</p>${btn('topic', '{相談|そうだん}の しかたを {見|み}る', '', 'short')}</div>`
        : !r.isPayday && r.left === 0 ? `<div class="card note"><p>${j(`きょうの ぶんは おしまい。${r.tomorrow !== null ? `あしたは だいたい <b>${yen(r.tomorrow)}</b> つかえるよ。` : 'あしたは お{金|かね}の {日|ひ}だよ。'}`)}</p></div>` : ''}
      ${L.diffDays(last, t) >= 2 ? `<div class="card"><p>${j('おかえり。{書|か}いて いない {日|ひ}が あっても だいじょうぶ。{今|いま} ある お{金|かね}だけ おしえてね。')}</p>${btn('go', '{今|いま}の お{金|かね}を {入|い}れる', '', 'fix')}</div>` : ''}
      ${soon ? `<h2>${j('つぎに {払|はら}う もの')}</h2><div class="card">${billRow(soon)}</div>` : ''}
      ${mine.length ? `<h2>きょう つかった もの</h2><div class="card">${mine.map(l => `<div class="row"><div><b>${yen(l.amount)}</b><span class="sub">${esc(l.cat || '')}</span></div>${l.locked ? '' : btn('del', 'けす', 'small', l.id)}</div>`).join('')}</div>` : ''}${tab('home')}`;
  },
  spend() {
    const r = L.summary(S), n = +V.amount || 0, after = r.left - n;
    if (V.photo === 'ok') return `${back()}<h1>${j('{合計|ごうけい}は これで あってる？')}</h1><div class="today"><div class="yen">${n.toLocaleString('ja-JP')}<small>円</small></div>
      ${r.isPayday ? '' : `<p class="sub">${after >= 0 ? j(`きょうの のこりは ${yen(after)}に なるよ`) : j('きょうの ぶんを こえるよ。あしたからの ぶんで ととのえるね')}</p>`}</div>
      <div class="stack">${btn('spendok', 'あってる', 'main')}${btn('photofix', 'ちがう')}</div>`;
    return `${back()}<h1>いくら つかった？</h1>${receiptBox()}${pad()}
      <p class="sub" style="text-align:center">${n && !r.isPayday ? (after >= 0 ? j(`きょうの のこりは ${yen(after)}に なるよ`) : j('きょうの ぶんを こえるよ。あしたからの ぶんで ととのえるね')) : j('{買|か}う {前|まえ}に {入|い}れて、のこりを {見|み}ても いいよ')}</p>
      <div class="chips" role="group" aria-label="なにに つかった（えらばなくても いい）">${CATS.map(c => btn('cat', c, '', c, pressed(V.cat === c))).join('')}</div>
      ${btn('spendok', 'つかった', 'main', '', n && !V.busy ? '' : 'disabled')}`;
  },
  income: () => V.step2
    ? `<h1>${j('そのつぎに お{金|かね}が {入|はい}るのは いつ？')}</h1>${datePick()}${btn('incomeok', 'できた', 'main', '', V.date ? '' : 'disabled')}`
    : `${back()}<h1>${j('いくら {入|はい}った？')}</h1>${pad()}${btn('incomenext', 'つぎへ', 'main', '', +V.amount ? '' : 'disabled')}`,
  extra: () => `${back('settings')}<h1>${j('いくら {入|はい}った？')}</h1>${pad()}${btn('extraok', 'たす', 'main', '', +V.amount ? '' : 'disabled')}`,
  wait: () => `${back()}<h1>${j('いつごろ {入|はい}りそう？')}</h1>${datePick()}${btn('waitok', 'できた', 'main', '', V.date ? '' : 'disabled')}<p class="sub">${j('{入|はい}らなくて こまった ときは「こまった」を {見|み}てね。')}</p>`,
  fix: () => `${back()}<h1>${j('{今|いま}、お{金|かね}は いくら ある？')}</h1><p class="sub">${j('ずれて いても だいじょうぶ。ここで そろいます。')}</p>${pad()}${btn('fixok', 'これで そろえる', 'main', '', V.amount ? '' : 'disabled')}`,
  bills: () => `<h1>${j('{払|はら}う もの')}</h1>${S.bills.length ? `<p class="sub">${j('この お{金|かね}は、「きょう つかえる お{金|かね}」から {先|さき}に よけて あります。')}</p><div class="card">${[...S.bills].sort((a, b) => a.due < b.due ? -1 : 1).map(b => billRow(b, true)).join('')}</div>` : `<p>${j('まだ ありません。{家賃|やちん}や スマホ{代|だい}を {入|い}れて おくと、つかいすぎを ふせげます。')}</p>`}<h2>たす</h2>${billPicker()}${tab('bills')}`,
  bill() {
    const to = V.from;
    if (V.step === 'name') return `${back(to)}<h1>${j('なにを {払|はら}う？')}</h1><label>なまえ<input data-i="billname" maxlength="20" value="${esc(V.bname)}"></label>${btn('billstep', 'つぎへ', 'main', 'amount')}`;
    if (V.step === 'amount') return `${back(to)}<h1>${billName(V.bname)}は ${j('{毎月|まいつき} いくら？')}</h1><p class="sub">${j('{毎月|まいつき} かわる ときは、{多|おお}めに。')}</p>${pad()}${btn('billstep', 'つぎへ', 'main', 'day', +V.amount ? '' : 'disabled')}`;
    return `${back(to)}<h1>${billName(V.bname)}は ${j('{毎月|まいつき} {何日|なんにち}に {払|はら}う？')}</h1><p class="sub">${j('{月|つき}の おわりなら 31を えらんでね。')}</p><div class="days">${Array.from({ length: 31 }, (_, i) => btn('billsave', String(i + 1), '', i + 1)).join('')}</div>`;
  },
  pay() {
    const b = S.bills.find(x => x.id === V.id);
    return `${back('bills')}<h1>${billName(b.name)}を ${j('{払|はら}った？')}</h1><p class="sub">${j('{金額|きんがく}が ちがう ときは、なおしてね。')}</p>${pad()}${btn('payok', '{払|はら}った', 'main', '', +V.amount ? '' : 'disabled')}`;
  },
  help: () => `<h1>なにに こまってる？</h1><div class="stack">${Object.entries(HELP).map(([k, h]) => btn('topic', h[0], '', k)).join('')}</div>
    <h2>${j('お{金|かね}の {支援|しえん}')}</h2>${btn('go', 'つかえる お{金|かね}の {支援|しえん}を さがす', '', 'shien')}
    <h2>${j('{人|ひと}に {話|はな}したい')}</h2><div class="stack">${helperBtn()}${telBtn('yori')}${btn('go', 'お{金|かね}の ようすを {人|ひと}に {見|み}せる', '', 'share')}${btn('go', S.helper.tel ? '{相談|そうだん}する {人|ひと}を かえる' : '{相談|そうだん}する {人|ひと}を {入|い}れる', 'link', 'helper')}</div>${tab('help')}`,
  topic() {
    const h = HELP[V.id];
    return `<div class="top">${back('help')}${'speechSynthesis' in window ? btn('speak', '{声|こえ}で {聞|き}く', 'small', V.id) : ''}</div><h1>${j(h[0])}</h1><div class="card"><ol>${h[1].map(x => `<li>${j(x)}</li>`).join('')}</ol></div>
      ${h[3] ? `<p class="card note">${j(h[3])}</p>` : ''}${['short', 'late'].includes(V.id) ? officeBox(V.id) : ''}<h2>${j('{電話|でんわ}する')}</h2><div class="stack">${helperBtn()}${h[2].map(telBtn).join('')}</div>${h[2].includes('yori') ? `<p class="sub" style="margin-top:10px">${j('{岩手|いわて}・{宮城|みやぎ}・{福島|ふくしま}の {人|ひと}は 0120-279-226')}</p>` : ''}${tab('help')}`;
  },
  shien: () => `${back('help')}<h1>${j('つかえる お{金|かね}の {支援|しえん}')}</h1><p class="sub">${j('もらえる お{金|かね}や、かえさなくて よくなる お{金|かね}が あるかも。')}</p>
    <div class="stack">${btn('shienq', 'しつもんに こたえて さがす', 'main', '0')}${btn('go', 'ぜんぶ {見|み}る', '', 'shienall')}</div>
    <h2>${j('お{金|かね}の しるし')}</h2><div class="card">${Object.keys(SH.KINDS).map(k => `<div class="row"><div><b>${kindTag(k)}</b><span class="sub">${j(SH.KINDS[k][2])}</span></div></div>`).join('')}</div>${tab('help')}`,
  shienq() {
    const [key, title, opts] = SH.QUESTIONS[V.step];
    return `${btn('shienback', '← もどる', 'small')}<p class="sub">${V.step + 1} / ${SH.QUESTIONS.length}</p><h1>${j(title)}</h1>
      <div class="stack">${opts.map(([v, t]) => btn('shiena', t, '', v, pressed(SA[key] === v))).join('')}${btn('shiena', 'わからない・{答|こた}えたくない', 'link', '')}</div>`;
  },
  shienres() {
    SA.from = 'shienres';
    return `${back('shien')}<h1>${j('つかえる かもしれない {支援|しえん}')}</h1><p class="card note">${j('{本当|ほんとう}に つかえるかは、{窓口|まどぐち}で きまります。まずは {相談|そうだん}して みよう。')}</p>
      ${shienGroups(SH.match(SA))}<div class="stack" style="margin-top:20px">${btn('go', 'ぜんぶ {見|み}る', '', 'shienall')}${btn('shienq', 'もういちど こたえる', 'link', '0')}</div>${tab('help')}`;
  },
  shienall() {
    SA.from = 'shienall';
    const lv = V.lv || '', list = SH.LIST.filter(s => !lv || s.level === lv);
    return `${back('shien')}<h1>${j('{支援|しえん}の いちらん')}</h1>
      <div class="chips">${[['', 'ぜんぶ'], ['kuni', '{国|くに}'], ['ken', '{県|けん}'], ['minkan', '{財団|ざいだん}'], ['chiiki', '{地域|ちいき}']].map(([v, t]) => btn('shienlv', t, '', v, pressed(lv === v))).join('')}</div>
      ${shienGroups(SH.match({}, list))}${tab('help')}`;
  },
  shiend() {
    const s = SH.LIST.find(x => x.id === V.id);
    const when = s.always ? '{地域|ちいき}で ちがうので、{窓口|まどぐち}で {聞|き}いてね。' : s.checked ? `この じょうほうは ${s.checked.slice(0, 4)}{年|ねん}${md(s.checked)}に たしかめました。かわる ことが あります。` : 'この じょうほうは まだ くわしく たしかめて いません。かならず {窓口|まどぐち}で {聞|き}いてね。';
    return `${back(SA.from || 'shienall')}<p style="margin-top:12px">${kindTag(s.kind)}</p><h1>${j(s.name)}</h1><p class="sub">${j(SH.LEVELS[s.level])}${s.care ? j('・{施設|しせつ}や {里親|さとおや}さんの ところで くらした {人|ひと}{向|む}け') : ''}</p>
      <div class="card"><p>${j(s.what)}</p><p>${j(s.money)}</p>${s.free ? `<p><b>${j(s.free)}</b></p>` : ''}</div>
      ${s.kind === 'loan' ? `<p class="card note">${j('かりた お{金|かね}は かえします。かりる {前|まえ}に、だれかに {相談|そうだん}してね。')}</p>` : ''}
      <h2>${j('{相談|そうだん}する ところ')}</h2><p>${j(s.where)}</p>${shienLink(s)}
      <h2>${j('{人|ひと}に {話|はな}したい')}</h2><div class="stack">${helperBtn()}${telBtn('yori')}</div>
      <p class="sub" style="margin-top:16px">${j(when)}</p>${tab('help')}`;
  },
  share: () => `${back('help')}<h1>${j('この {文|ぶん}を {見|み}せる')}</h1><p class="sub">${j('{自分|じぶん}で {押|お}すまで、だれにも {送|おく}られません。')}</p><div class="card"><pre>${esc(shareText())}</pre></div>${btn('share', navigator.share ? '{送|おく}る {人|ひと}を えらぶ' : '{文|ぶん}を コピーする', 'main')}`,
  area: () => `${btn('topic', '← もどる', 'small', V.id)}<h1>${j('どこに {住|す}んでる？')}</h1><p class="sub">${j('この スマホに のこします。{役所|やくしょ}を さがす ボタンを {押|お}すと、{県|けん}と {市|し}の {名前|なまえ}だけが Googleに {送|おく}られます。')}</p>
    <label>${j('{都道府県|とどうふけん}')}<select data-i="pref"><option value="">えらぶ</option>${PREFS.map(p => `<option ${p === S.area.pref ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
    <label>${j('{市|し}・{区|く}・{町|まち}・{村|むら}')}<input data-i="city" maxlength="20" placeholder="れい：国分寺市" value="${esc(S.area.city)}"></label>${btn('areaok', 'できた', 'main')}`,
  helper: () => `${back('help')}<h1>${j('こまった とき、だれに {話|はな}す？')}</h1><p class="sub">${j('{施設|しせつ}の {職員|しょくいん}さん、{里親|さとおや}さん、{支援|しえん}の {人|ひと}など')}</p><label>なまえ<input data-i="hname" maxlength="20" value="${esc(S.helper.name)}"></label><label>${j('{電話|でんわ}{番号|ばんごう}')}<input data-i="htel" type="tel" maxlength="20" value="${esc(S.helper.tel)}"></label>${btn('helperok', 'ほぞん', 'main')}`,
  settings: () => `${back()}<h1>せってい</h1><div class="stack">${btn('go', '{今|いま}の お{金|かね}を なおす', '', 'fix')}${btn('go', 'お{金|かね}が {入|はい}った', '', 'extra')}${btn('go', 'つぎに お{金|かね}が {入|はい}る {日|ひ}を かえる', '', 'wait')}</div>
    <h2>${j('{見|み}やすさ')}</h2><div class="stack">${btn('opt', 'ふりがなを つける', '', 'furi', pressed(S.furi))}${btn('opt', '{文字|もじ}を {大|おお}きく する', '', 'big', pressed(S.big))}</div>
    <h2>${j('ぜんぶ {消|け}す')}</h2>${V.sure ? `<div class="card note"><p>${j('{入|い}れた ものが ぜんぶ {消|き}えます。もとに もどせません。')}</p><div class="stack">${btn('go', 'やめる', 'main', 'home')}${btn('wipe', '{消|け}す')}</div></div>` : btn('sure', 'さいしょから やりなおす', 'link')}`,
};
const billPicker = () => `<div class="chips">${PRESET.filter(n => !S.bills.some(b => b.name === n)).map(n => btn('bill', '＋ ' + (PFURI[n] || n), '', n)).join('')}${btn('bill', '＋ そのほか', '', '')}</div>`;
function billRow(b, edit) {
  const late = b.due < L.today();
  return `<div class="row"><div><b>${billName(b.name)} ${yen(b.amount)}</b><span class="sub">${md(b.due)}${late ? j('・もう {払|はら}った？') : ''}</span>${edit ? `<button class="link small" style="padding-left:0" data-a="billdel" data-v="${b.id}" aria-label="${esc(b.name)}を けす">けす</button>` : ''}</div>${btn('pay', '{払|はら}った', 'small', b.id)}</div>`;
}

function render(top) {
  const f = document.activeElement?.dataset;
  const key = f?.a && [f.a, f.v];
  document.documentElement.className = (S.big ? 'big' : '') + (S.furi ? '' : ' nofuri');
  const app = $('#app');
  app.innerHTML = VIEWS[V.name]();
  app.className = app.querySelector('nav') ? '' : 'full';
  if (top) {
    scrollTo(0, 0);
    const h = app.querySelector('h1');
    if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); }
  } else if (key) [...app.querySelectorAll('[data-a]')].find(e => e.dataset.a === key[0] && e.dataset.v === key[1])?.focus({ preventScroll: true });
}
const go = (name, o = {}) => { window.speechSynthesis?.cancel(); V = { name, ...o }; render(true); };
const add = o => S.log.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: L.today(), ...o });
const val = k => $(`[data-i=${k}]`).value.trim();

const ACT = {
  go: v => v.startsWith('area:') ? go('area', { id: v.slice(5) }) : go(v),
  topic: v => v.startsWith('s:') ? go('shiend', { id: v.slice(2) }) : go('topic', { id: v }),
  shienq: v => go('shienq', { step: +v }),
  shiena(v) {
    SA[SH.QUESTIONS[V.step][0]] = v;
    if (V.step < SH.QUESTIONS.length - 1) { V.step++; render(true); } else go('shienres');
  },
  shienback: () => V.step > 0 ? (V.step--, render(true)) : go('shien'),
  shienlv: v => { V.lv = v; render(); },
  shiend: v => go('shiend', { id: v }),
  undo() {
    if (!undoState) return;
    S = JSON.parse(undoState); undoState = null; save(); toast('もどしたよ', false); go('home');
  },
  key(k) {
    // 前に入っていた金額は、最初の数字で上書きする
    let a = V.prefill && k !== 'x' ? '' : V.amount || '';
    V.prefill = false;
    a = k === 'x' ? a.slice(0, -1) : (a + k).slice(0, 7).replace(/^0+(?=\d)/, '');
    V.amount = a; render();
  },
  date: v => { V.date = v; V.cal = ''; render(); },
  cal: v => { V.cal = v; render(); },
  cand: v => { V.amount = v; V.prefill = true; render(); },
  photofix: () => { V.photo = 'pick'; V.cands = V.cands.filter(n => n !== +V.amount); V.amount = ''; V.prefill = false; render(true); },
  photocancel: () => { V.token = null; V.busy = false; render(); },
  cat: v => { V.cat = V.cat === v ? '' : v; render(); },
  setup: () => go('s1'),
  s1ok: () => { change('', () => { S.balance = +V.amount; }); go('s2'); },
  s2ok: () => { change('', () => { S.payday = V.date; }); go('s3'); },
  finish: () => { change('', () => { S.ready = true; S.checked = L.today(); }); go('home'); },
  spendok() {
    const a = +V.amount, cat = V.cat || '';
    change(`${yen(a)} きろくしたよ`, () => { S.balance -= a; add({ type: 'spend', amount: a, cat }); }); go('home');
  },
  del(id) {
    change('けしたよ', () => { const i = S.log.findIndex(l => l.id === id); if (i >= 0) { S.balance += S.log[i].amount; S.log.splice(i, 1); } }); render();
  },
  incomenext: () => { V.step2 = true; V.date = L.addMonth(S.payday); if (V.date <= L.today()) V.date = L.addMonth(L.today()); render(true); },
  incomeok() {
    const a = +V.amount, d = V.date;
    change(`${yen(a)} はいったよ`, () => { S.balance += a; S.payday = d; add({ type: 'income', amount: a }); }); go('home');
  },
  extraok() { const a = +V.amount; change(`${yen(a)} たしたよ`, () => { S.balance += a; add({ type: 'income', amount: a }); }); go('home'); },
  waitok() { const d = V.date; change('かえたよ', () => { S.payday = d; }); go('home'); },
  fixok() {
    const a = +V.amount;
    // そろえた後に古い記録を消すと金額がずれるので、消せなくする
    change('そろえたよ', () => { S.balance = a; S.log.forEach(l => { l.locked = true; }); add({ type: 'fix', amount: a }); }); go('home');
  },
  bill: v => go('bill', { bname: v, step: v ? 'amount' : 'name', from: S.ready ? 'bills' : 's3' }),
  billstep(v) {
    if (V.step === 'name') { V.bname = val('billname'); if (!V.bname) return toast('なまえを いれてね', false); }
    V.step = v; render(true);
  },
  billsave(v) {
    const day = +v, b = { id: 'b' + Date.now().toString(36), name: V.bname, amount: +V.amount, day, due: L.nextDue(L.today(), day) }, from = V.from;
    change(S.ready ? 'たしたよ' : '', () => S.bills.push(b)); go(from);
  },
  billdel(id) { change('けしたよ', () => { S.bills = S.bills.filter(b => b.id !== id); }); render(); },
  pay: id => go('pay', { id, amount: String(S.bills.find(b => b.id === id).amount), prefill: true }),
  payok() {
    const b = S.bills.find(x => x.id === V.id), a = +V.amount;
    change('おつかれさま。きろくしたよ', () => { S.balance -= a; b.due = L.addMonth(b.due, b.day); add({ type: 'bill', amount: a, cat: b.name }); }); go('home');
  },
  areaok() {
    const pref = val('pref'), city = val('city').normalize('NFKC');
    if (!pref || !city) return toast(pref ? '市や 区の なまえを いれてね' : '都道府県を えらんでね', false);
    change('ほぞんしたよ', () => { S.area = { pref, city }; }); ACT.topic(V.id);
  },
  helperok() { const name = val('hname'), tel = val('htel'); change('ほぞんしたよ', () => { S.helper = { name, tel }; }); go('help'); },
  opt(v) { change('', () => { S[v] = !S[v]; }); render(); },
  sure: () => { V.sure = true; render(); },
  wipe() { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '-broken'); undoState = null; $('#toast').innerHTML = ''; S = blank(); go('welcome'); },
  async share() {
    const text = shareText();
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast('コピーしたよ', false); }
    } catch (e) { if (e.name !== 'AbortError') toast('できませんでした。画面を そのまま 見せてね', false); }
  },
  speak(id) {
    const h = HELP[id], u = new SpeechSynthesisUtterance([h[0], ...h[1], h[3] || ''].join('。').replace(/\{[^|]+\|([^}]+)\}/g, '$1'));
    u.lang = 'ja-JP'; u.rate = .9; speechSynthesis.cancel(); speechSynthesis.speak(u);
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACT[b.dataset.a](b.dataset.v); });
document.addEventListener('change', e => {
  if (e.target.dataset.c === 'photo' && e.target.files[0]) readPhoto(e.target.files[0]);
});
// 日付が変わったまま開きっぱなしのとき、今日の金額を出し直す
let shown = L.today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== L.today()) { shown = L.today(); if (V.name === 'home') render(); } });
if (V.name === 'welcome' && S.payday) V.name = 's3';
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
