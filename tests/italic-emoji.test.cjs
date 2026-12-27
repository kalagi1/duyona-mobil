const test = require('node:test');
const assert = require('node:assert/strict');
const { createRenderer } = require('./helpers/feed-render.cjs');

function render(text, fontStyle) {
  const r = createRenderer(390, 'Açık', { react: { useMemo: fn => fn() } });
  const HashtagText = r.load('app/components/HashtagText.jsx').default;
  const upright = [], all = [];
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node === 'string') return all.push(node);
    if (!node?.props) return;
    if (String(node.key).startsWith('emoji-')) {
      assert.equal(r.RN.StyleSheet.flatten(node.props.style).fontStyle, 'normal');
      upright.push(node.props.children);
    }
    walk(node.props.children);
  };
  walk(HashtagText({ text, style: [{ fontSize: 15 }, { fontStyle }] }));
  return { upright, text: all.join('') };
}

test('emoji inside italic text is drawn upright and the text is unchanged', () => {
  for (const [text, expected] of [
    ['merak ettim😂', ['😂']],
    ['hep 😅 ve 😍😍!', ['😅', '😍😍']],
    ['aile 👨‍👩‍👧 el 👍🏽 bayrak 🇹🇷 kalp ❤️ tuş 1️⃣', ['👨‍👩‍👧', '👍🏽', '🇹🇷', '❤️', '1️⃣']],
    ['#huzur 😍 2026 (3*4)', ['😍']],
    ['Kibar nazik ola ola', []],
  ]) {
    const result = render(text, 'italic');
    assert.deepEqual(result.upright, expected);
    assert.equal(result.text, text);
  }
});

test('non-italic text is left as it was', () => {
  assert.deepEqual(render('selam 😂', 'normal'), { upright: [], text: 'selam 😂' });
});
