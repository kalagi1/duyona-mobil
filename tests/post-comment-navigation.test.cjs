const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

const fixture = { id: 42, user: { id: 2, name: 'Deniz' }, comments_count: 3 };
const variants = [
  { text_category: 'thought', caption: 'Düşünce' },
  { text_category: 'poem', caption: 'Şiir\nDize' },
  { text_category: 'book', title: 'Kitap', caption: 'Kitap yorumu' },
  { media: [{ path: 'photo.jpg' }] },
  { media: [{ path: 'one.jpg' }, { path: 'two.jpg' }] },
  { video_path: 'video.mp4' },
  { text_category: 'audio', audio_path: 'voice.m4a' },
  { is_quote: true, quoted_post_id: 7, quoted_post: { id: 7, caption: 'Kaynak' } },
];

test('every post type opens detail at the top when its comment icon is pressed', () => {
  for (const variant of variants) {
    const r = createRenderer();
    const Card = r.load('app/components/FeedPostCard.jsx').default;
    renderToStaticMarkup(r.React.createElement(Card, { post: { ...fixture, ...variant } }));
    const comment = r.interactions.find(p => p.accessibilityLabel === '3 yorum, yorumları aç');
    assert.ok(comment, JSON.stringify(variant));
    let stopped = false;
    comment.onPress({ stopPropagation() { stopped = true; } });
    assert.ok(stopped);
    assert.deepEqual(r.calls, [{ pathname: '/post/detail', params: { id: '42' } }]);
  }
});

test('detail comment action stays on the page and invokes its scroll handler', () => {
  const r = createRenderer();
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  let scrolled = 0;
  renderToStaticMarkup(r.React.createElement(Card, {
    post: fixture, detail: true, onCommentsPress: () => scrolled++,
  }));
  r.interactions.find(p => p.accessibilityLabel === '3 yorum, yorumları aç').onPress({ stopPropagation() {} });
  assert.equal(scrolled, 1);
  assert.deepEqual(r.calls, []);
});

test('closed comments expose no comment action', () => {
  const r = createRenderer();
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  renderToStaticMarkup(r.React.createElement(Card, { post: { ...fixture, comments_closed: 1 } }));
  assert.ok(!r.interactions.some(p => p.accessibilityLabel?.includes('yorumları aç')));
});

test('photo and video viewers close before opening the selected post detail on mobile and desktop', async () => {
  for (const width of [390, 1200]) {
    for (const variant of [{ media: [{ path: 'photo.jpg' }] }, { video_path: 'video.mp4' }]) {
      let closed = false;
      const r = createRenderer(width, 'Açık', {
        '../AppModal': { __esModule: true, default: p => p.children },
        './MediaVideoPlayer': { __esModule: true, default: () => null, MediaVideoControls: () => null },
        '../SheetOverlayHost': { __esModule: true, default: () => null },
        '../comments/CommentsSheet': { __esModule: true, default: () => { throw Error('Separate comments must not render'); } },
      });
      const Viewer = r.load('app/components/feed/PostMediaViewer.jsx').default;
      renderToStaticMarkup(r.React.createElement(Viewer, {
        posts: [{ ...fixture, ...variant }], selection: { postId: 42 }, onClose: () => { closed = true; },
      }));
      const comment = r.interactions.find(p => p.accessibilityLabel === 'Yorumları aç');
      assert.ok(comment);
      comment.onPress();
      assert.ok(closed);
      assert.deepEqual(r.calls, []);
      await new Promise(resolve => setTimeout(resolve, 400));
      assert.deepEqual(r.calls, [{ pathname: '/post/detail', params: { id: '42' } }]);
    }
  }
});
