const test = require('node:test'), assert = require('node:assert');
const { createHash } = require('node:crypto');
const { lines, compare, targets } = require('./check.js');
const h = s => createHash('sha256').update(s).digest('hex').slice(0, 12);
test('金額が変わると、その行が出る', () => {
  const old = lines('<p>月額<b>50,000円</b></p><p>2年まで</p>').map(h);
  assert.deepStrictEqual(compare(old, lines('<p>月額<b>60,000円</b></p><p>2年まで</p>')), { added: ['月額60,000円'], removed: 1 });
});
test('見た目やスクリプトだけの変更は無視する', () => {
  const old = lines('<p>月額50,000円</p><script>a=1</script>').map(h);
  assert.deepStrictEqual(compare(old, lines('<div class="x">  月額50,000円 </div><script>a=2</script>')), { added: [], removed: 0 });
});
test('PDFが新しい版に変わると気づく', () => {
  const old = lines('<a href="d/202610jidou.pdf">案内</a>').map(h);
  assert.deepStrictEqual(compare(old, lines('<a href="d/202710jidou.pdf">案内</a>')).added, ['PDF: 202710jidou.pdf']);
});
test('同じページは1回だけ見る', () => {
  const t = targets([{ id: 'a', src: 'https://x/' }, { id: 'b', src: 'https://x/' }, { id: 'c', src: '' }]);
  assert.deepStrictEqual(t[0], { url: 'https://x/', ids: ['a', 'b'] });
});
