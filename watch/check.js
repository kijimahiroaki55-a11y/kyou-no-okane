// 支援制度の元ページが、前に確かめたときから変わったかを調べる
//   node watch/check.js          変わったところを表示する（何も書きかえない）
//   node watch/check.js --save   内容を確かめたあと、今の状態を基準として保存する
// 公開リポジトリにページの文章を写さないよう、基準は行ごとのハッシュだけを持つ
const { execFile } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const { createHash } = require('node:crypto');
const BASE = path.join(__dirname, 'base.json');
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12);

// 制度の元ページのほかに見るページ。年度ごとにページが変わるものは、一覧ページも見る
const EXTRA = [
  { id: 'shinohara', url: 'https://ysmf.or.jp/program/welfare_support/' },
  { id: 'shugaku', url: 'https://www.mext.go.jp/a_menu/koutou/hutankeigen/index.htm' },
];

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', yen: '¥' };
function lines(html) {
  const links = [...html.matchAll(/href=["']([^"']+\.pdf)[^"']*["']/gi)].map(m => 'PDF: ' + m[1].split('/').pop());
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|header|nav|footer)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(b|i|u|em|strong|span|a|sup|sub|font|small|ruby|wbr)\b[^>]*>/gi, '').replace(/<[^>]+>/g, '\n')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
  return [...new Set([...text.split('\n').map(l => l.normalize('NFKC').replace(/\s+/g, ' ').trim()).filter(l => l.length > 1), ...links])];
}
function decode(buf) {
  const cs = /charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4000).toString('latin1'))?.[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder().decode(buf); }
}
const get = url => new Promise((ok, ng) => execFile('curl', ['-sSL', '--fail', '-m', '25', '--retry', '2', '-A', 'Mozilla/5.0', url],
  { encoding: 'buffer', maxBuffer: 5e7 }, (e, out, err) => e ? ng(new Error(String(err).trim().split('\n').pop() || e.message)) : ok(out)));

async function read(url) {
  const buf = await get(url);
  if (buf.subarray(0, 5).toString() === '%PDF-') return ['PDFの中身 ' + hash(buf)];
  const l = lines(decode(buf));
  if (l.length < 10) throw new Error('文章がほとんど読めない（ページの作りが変わったかも）');
  return l;
}
function compare(old, now) {
  const o = new Set(old), n = new Set(now.map(hash));
  return { added: now.filter(l => !o.has(hash(l))), removed: old.filter(h => !n.has(h)).length };
}
function targets(list) {
  const t = new Map();
  for (const { id, url } of [...list.filter(s => s.src).map(s => ({ id: s.id, url: s.src })), ...EXTRA]) t.set(url, [...(t.get(url) || []), id]);
  return [...t].map(([url, ids]) => ({ url, ids }));
}

async function main() {
  require('../shien.js');
  const save = process.argv.includes('--save');
  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : { pages: {} };
  const list = targets(globalThis.Shien.LIST), next = { saved: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' }), pages: {} };
  const res = await Promise.all(list.map(async t => { try { return { ...t, now: await read(t.url) }; } catch (e) { return { ...t, error: e.message }; } }));
  const count = { same: 0, changed: 0, failed: 0, fresh: 0 };
  console.log(`基準の日: ${base.saved || 'まだない'}`);
  for (const r of res) {
    const old = base.pages[r.url];
    if (r.error) { count.failed++; if (old) next.pages[r.url] = old; console.log(`\n[読めない] ${r.ids} ${r.url}\n  ${r.error}`); continue; }
    next.pages[r.url] = r.now.map(hash);
    if (!old) { count.fresh++; console.log(`\n[基準なし] ${r.ids} ${r.url}`); continue; }
    const d = compare(old, r.now);
    if (!d.added.length && !d.removed) { count.same++; continue; }
    count.changed++;
    console.log(`\n[変更あり] ${r.ids} ${r.url}\n  消えた行: ${d.removed}、新しい行: ${d.added.length}`);
    for (const l of d.added.slice(0, 60)) console.log('  + ' + l.slice(0, 400));
    if (d.added.length > 60) console.log(`  （ほか ${d.added.length - 60} 行）`);
  }
  console.log(`\n結果: 全${res.length}ページ / 変更なし ${count.same} / 変更あり ${count.changed} / 読めない ${count.failed} / 基準なし ${count.fresh}`);
  if (save) { fs.writeFileSync(BASE, JSON.stringify(next, null, 0) + '\n'); console.log('基準を保存しました'); }
}
module.exports = { lines, compare, targets };
if (require.main === module) main();
