// 実行: node --test
const test = require('node:test'), assert = require('node:assert');
require('./shien.js');
const { match, LIST, KINDS, LEVELS } = globalThis.Shien;
const ids = a => match(a).map(s => s.id);
test('わからないだけなら全部出る', () => assert.strictEqual(match({}).length, LIST.length));
test('質問は2つ。施設のことは聞かない', () => assert.deepStrictEqual(globalThis.Shien.QUESTIONS.map(q => q[0]), ['life', 'need']));
test('施設向けの制度も、答えに合えば出る', () => assert.ok(ids({ life: 'study', need: 'school' }).includes('yume')));
test('仕事がなくて家賃に困っている人には住居確保給付金', () => assert.ok(ids({ life: 'nojob', need: 'rent' }).includes('jukyo')));
test('もらえるが先、借りて返すものは後、地域はいちばん最後', () => {
  const r = match({ need: 'life' }), k = r.map(s => s.kind);
  assert.ok(k.indexOf('get') < k.indexOf('loan'));
  assert.strictEqual(r.at(-1).id, 'chiiki');
});
test('障害や病気を選ぶと、くらしに関係なく3つの制度と地域が出る', () => {
  for (const life of ['', 'study', 'next', 'work', 'nojob'])
    assert.deepStrictEqual(ids({ life, need: 'shougai' }), ['shougai-nenkin', 'techou', 'jiritsu-iryou', 'chiiki']);
});
test('地域のほかは、元のページと確かめた日がある', () => {
  for (const s of LIST) if (!s.always) assert.ok(s.src && s.checked, s.id);
});
test('働いている人や仕事がない人にも、資格の貸付が出る', () => {
  for (const life of ['study', 'next', 'work', 'nojob']) assert.ok(ids({ life, need: 'skill' }).includes('jiritsu-skill'), life);
});
test('スタート支援は、家賃・学校・資格で出る', () => {
  for (const need of ['rent', 'school', 'skill']) assert.ok(ids({ life: 'next', need }).includes('start'), need);
  assert.ok(!ids({ life: 'nojob', need: 'rent' }).includes('start'));
});
test('データの形がそろっている', () => {
  for (const s of LIST) {
    assert.ok(KINDS[s.kind] && LEVELS[s.level], s.id);
    assert.ok(Array.isArray(s.life) && Array.isArray(s.need) && s.name && s.what && s.where && s.link, s.id);
    if (s.checked) assert.match(s.checked, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.strictEqual(new Set(LIST.map(s => s.id)).size, LIST.length);
});
