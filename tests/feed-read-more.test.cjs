const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

test('a poem that fits in its ten-line preview has no premature expand button', () => {
  const r = createRenderer();
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  const { buildTextPostCaption } = r.load('app/src/lib/textPostLayout.js');
  const body = Array.from({ length: 7 }, (_, index) => `Kısa dize ${index + 1}`).join('\n');
  const caption = buildTextPostCaption({ category: 'poem', title: 'Başlık', source: 'Yazar', body });
  const html = renderToStaticMarkup(r.React.createElement(Card, { post: { id: 1, caption, text_category: 'poem' } }));
  assert.match(html, /Kısa dize 7/);
  assert.doesNotMatch(html, /Devamını gör/);
});

test('read more responds to actual overflow, expansion and reflow', () => {
  const states = [];
  let cursor = 0;
  const r = createRenderer(390, 'Açık', {
    react: {
      useState(initial) {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], next => {
          states[index] = typeof next === 'function' ? next(states[index]) : next;
        }];
      },
    },
  });
  const Expandable = r.load('app/components/ExpandablePostText.jsx').default;
  const render = () => {
    cursor = 0;
    const tree = Expandable({ text: 'Test içeriği', collapsedLines: 5 });
    const [container, , button] = tree.props.children;
    const [preview, measurement] = container.props.children.props.children;
    return { preview, measurement, button };
  };
  const measure = (node, height) => node.props.onLayout({ nativeEvent: { layout: { height } } });

  let view = render();
  assert.equal(view.preview.props.children.props.numberOfLines, 5);
  assert.equal(view.measurement.props.children.props.numberOfLines, undefined);
  assert.equal(view.measurement.props.importantForAccessibility, 'no-hide-descendants');
  measure(view.preview, 100);
  measure(view.measurement, 100);
  assert.equal(render().button, null);

  measure(view.measurement, 120);
  view = render();
  assert.equal(view.button.props.children.props.children, 'Devamını gör');
  let stopped = false;
  view.button.props.onPress({ stopPropagation: () => { stopped = true; } });
  view = render();
  assert.ok(stopped);
  assert.equal(view.preview.props.children.props.numberOfLines, undefined);
  assert.equal(view.measurement.props.children.props.numberOfLines, 5);
  assert.equal(view.button.props.children.props.children, 'Daha az gör');

  measure(view.preview, 80);
  measure(view.measurement, 80);
  assert.equal(render().button, null);
});

test('trailing blank lines are not shown or measured', () => {
  const r = createRenderer();
  const Expandable = r.load('app/components/ExpandablePostText.jsx').default;
  const html = renderToStaticMarkup(r.React.createElement(Expandable, { text: 'Bir\n\nIki..\n\n \n', collapsedLines: 5 }));
  assert.match(html, /Bir\n\nIki\.\.</);
  assert.doesNotMatch(html, /Iki\.\.\s/);
});
