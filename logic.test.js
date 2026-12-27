// 実行: node --test
const test = require('node:test'), eq = require('node:assert').strictEqual;
require('./logic.js');
const L = globalThis.Logic;
const st = o => ({ balance: 30000, payday: '2026-01-11', bills: [], log: [], ...o });
const spend = (amount, date = '2026-01-01') => ({ type: 'spend', amount, date });
test('残りを日数で割る', () => eq(L.summary(st(), '2026-01-01').left, 3000));
test('今日使うと今日の分だけ減る', () => {
  const r = L.summary(st({ balance: 29000, log: [spend(1000)] }), '2026-01-01');
  eq(r.budget, 3000); eq(r.left, 2000);
});
test('使いすぎは0円、明日の分で調整', () => {
  const r = L.summary(st({ balance: 21000, log: [spend(9000)] }), '2026-01-01');
  eq(r.left, 0); eq(r.tomorrow, 2333); eq(r.short, 0);
});
test('支払いを先によける・払っても枠は変わらない', () => {
  const b = { amount: 10000, day: 5, due: '2026-01-05' };
  eq(L.summary(st({ bills: [b] }), '2026-01-01').left, 2000);
  eq(L.summary(st({ balance: 20000, bills: [{ ...b, due: L.addMonth(b.due, 5) }] }), '2026-01-01').left, 2000);
});
test('過ぎた支払いと、お金の日当日の支払いもよける', () => {
  eq(L.reserved([{ amount: 1, day: 30, due: '2025-12-30' }], '2026-01-11'), 1);
  eq(L.reserved([{ amount: 1, day: 11, due: '2026-01-11' }], '2026-01-11'), 1);
});
test('足りないとき', () => eq(L.summary(st({ bills: [{ amount: 35000, day: 5, due: '2026-01-05' }] }), '2026-01-01').short, 5000));
test('月末の日付', () => {
  eq(L.nextDue('2026-02-01', 31), '2026-02-28');
  eq(L.addMonth('2026-02-28', 31), '2026-03-31');
  eq(L.nextDue('2026-12-28', 27), '2027-01-27');
});
test('役所さがしのリンク', () => {
  const o = c => L.office({ pref: '東京都', city: c });
  eq(new URL(o('国分寺市').web).searchParams.get('q'), '東京都 国分寺市 生活困窮 自立相談支援 窓口 (site:lg.jp OR site:tokyo.jp)');
  eq(new URL(o('北区').map).searchParams.get('query'), '東京都 北区役所');
  eq(new URL(o('瑞穂町').map).searchParams.get('query'), '東京都 瑞穂町役場');
  eq(new URL(o('a&b=c"').map).searchParams.get('query'), '東京都 a&b=c" 役所');
});
