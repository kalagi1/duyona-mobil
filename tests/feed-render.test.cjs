const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');
const fixture = { id: 42, user: { id: 2, name: 'Deniz Yılmaz', username: 'deniz' }, created_at: '2026-10-31', likes_count: 12, comments_count: 3, saves_count: 2, can_repost: true };
const meta = book => '\n\n__DUYONA_TEXT_POST_META__=' + encodeURIComponent(JSON.stringify({ align:'right', book }));

test('all content variants render through the shared shell without native runtime errors', () => {
  const r = createRenderer(); const Card = r.load('app/components/FeedPostCard.jsx').default;
  const posts = [
    { text_category:'thought', caption:'Bir düşünce' },
    { text_category:'poem', caption:'Şiir başlığı\nDize\n\nKıta' },
    { text_category:'book', title:'Kitap adı', caption:'Okur yorumu' + meta({author:'Kitap yazarı',genre:'Roman',rating:4.5,status:'bitti'}) },
    { caption:'Fotoğraf', media:[{path:'photo.jpg',width:1200,height:800}] },
    { caption:'Galeri', media:[{path:'a.jpg'},{path:'b.jpg'},{path:'c.jpg'}] },
    { text_category:'audio', caption:'Ses kaydı paylaşıldı.', audio_path:'sound.m4a', audio_duration:125 },
    { video_path:'video.mp4', video_duration_seconds:30 },
    {},
  ];
  for (const post of posts) {
    const html=renderToStaticMarkup(r.React.createElement(Card,{post:{...fixture,...post}}));
    assert.match(html,/Deniz Yılmaz/); assert.match(html,/Beğen/); assert.match(html,/Kaydet/);
  }
});
test('legacy media covers keep book metadata and spoilers, including like/comment actions', () => {
  const r=createRenderer(); const Card=r.load('app/components/FeedPostCard.jsx').default;
  const html=renderToStaticMarkup(r.React.createElement(Card,{post:{...fixture,text_category:'book',title:'Kitap adı',caption:'Gizli spoiler' + meta({author:'Yazar',genre:'Roman',rating:4.5,isSpoiler:true}),media:[{path:'cover.jpg'}]}}));
  for(const value of ['Kitap adı','Yazar','Roman','4.5','Spoiler','Beğen','yorumları aç'])assert.ok(html.includes(value),value);
  assert.ok(!html.includes('Gizli spoiler'));
});
test('anonymous author and hidden counters do not leak identity or unavailable actions', () => {
  const r=createRenderer(); const Card=r.load('app/components/FeedPostCard.jsx').default;
  const html=renderToStaticMarkup(r.React.createElement(Card,{post:{...fixture,caption:'İçerik',is_anonymous:1,hide_likes:true,comments_closed:'1',can_repost:false}}));
  assert.ok(!html.includes('Deniz Yılmaz')); assert.ok(!html.includes('@deniz'));
  assert.ok(!html.includes('beğenenleri göster')); assert.ok(!html.includes('yorumları aç'));
  assert.ok(!html.includes('Yeniden paylaş,'));
});
test('action presses stop parent navigation and dispatch exact post id once', () => {
  const r=createRenderer(); const Actions=r.load('app/components/feed/PostActions.jsx').default;
  const liked=[], saved=[]; let comments=0, stopped=0;
  renderToStaticMarkup(r.React.createElement(Actions,{post:fixture,onLikePress:id=>liked.push(id),onCommentsPress:()=>comments++,onSavePress:id=>saved.push(id)}));
  assert.deepEqual(liked,[]);
  for (const label of ['Beğen','Kaydet','3 yorum, yorumları aç']) {
    const action=r.interactions.find(p=>p.accessibilityLabel===label);
    assert.ok(action, label); action.onPress({stopPropagation(){stopped++;}});
  }
  assert.deepEqual(liked,[42]); assert.deepEqual(saved,[42]); assert.equal(comments,1); assert.equal(stopped,3);
});

test('dark preference applies shared semantic colors with readable text contrast', () => {
  const r=createRenderer(320,'Koyu'); const {useFeedAppearance}=r.load('app/src/theme/feedAppearance.js'); let colors;
  function Probe(){colors=useFeedAppearance();return null;}
  renderToStaticMarkup(r.React.createElement(Probe));
  assert.equal(colors.background,'#151719');
  const luminance = hex => {
    const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  };
  for(const value of [colors.text,colors.secondary,colors.primary]) {
    const a=luminance(value), b=luminance(colors.background);
    assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);
  }
});
test('anonymous poetry does not expose the profile name in the fallback author', () => {
  const r=createRenderer();const Card=r.load('app/components/FeedPostCard.jsx').default;
  const html=renderToStaticMarkup(r.React.createElement(Card,{post:{...fixture,is_anonymous:true,text_category:'poem',caption:'Bir dize\nBir dize daha'}}));
  assert.ok(!html.includes('Deniz Yılmaz')); assert.match(html,/Rumuz/);
});

test('an image tap opens media without triggering post navigation', () => {
  const r = createRenderer();
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  let stopped = 0, beforeOpen = 0;
  renderToStaticMarkup(r.React.createElement(Card, {post:{...fixture, media:[{path:'photo.jpg'}]},onBeforeOpenMedia:()=>beforeOpen++}));
  const action = r.interactions.find(props => props.accessibilityLabel === 'Görseli aç');
  assert.ok(action);
  action.onPress({stopPropagation(){stopped++;}});
  assert.equal(stopped, 1);
  assert.equal(beforeOpen, 1);
  assert.deepEqual(r.calls, []);
});

test('full-screen media fills its page with the installed native StyleSheet API', () => {
  const r = createRenderer();
  r.load('app/components/feed/PostMediaViewer.jsx');
  const sheet = r.styleSheets.find(styles => styles.shell && styles.footer);
  assert.ok(sheet);
  for (const name of ['fill', 'center']) {
    assert.equal(sheet[name].position, 'absolute');
    for (const edge of ['top', 'right', 'bottom', 'left']) assert.equal(sheet[name][edge], 0);
  }
});

test('no screen spreads the removed StyleSheet.absoluteFillObject, which silently loses its position', () => {
  const { readdirSync, readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const files = ['app', 'modules'].flatMap(folder => readdirSync(folder, { recursive: true }).map(name => join(folder, String(name))))
    .filter(name => /\.(jsx?|tsx?)$/.test(name) && !name.includes('node_modules'));
  assert.ok(files.length > 100);
  assert.deepEqual(files.filter(name => readFileSync(name, 'utf8').includes('absoluteFillObject')), []);
});

test('the media viewer leaves loading to the photo and video themselves', () => {
  const source = require('node:fs').readFileSync('app/components/feed/PostMediaViewer.jsx', 'utf8');
  // Ustteki ikinci isaret tam ekran siyah perdeye donerse, takilan videonun goruntusunu kapatir.
  assert.ok(!source.includes('loadingCover'));
  assert.ok(source.includes('Görsel yükleniyor'));
});

test('single images and galleries use half-screen width and preserve their own proportions', () => {
  for (const width of [320, 390, 600]) {
    for (const count of [1, 2, 4]) {
      const r = createRenderer(width);
      const Card = r.load('app/components/FeedPostCard.jsx').default;
      const media = Array.from({ length: count }, (_, i) => ({ path: `photo-${i}.jpg`, width: i % 2 ? 1200 : 600, height: i % 2 ? 800 : 900 }));
      renderToStaticMarkup(r.React.createElement(Card, { post: { ...fixture, media } }));
      const images = r.interactions.filter(props => /^Görsel(?:i aç| \d+)$/.test(props.accessibilityLabel || ''));
      assert.equal(images.length, count);
      images.forEach((props, index) => {
        const style = r.RN.StyleSheet.flatten(props.style);
        assert.equal(style.width, width / 2);
        assert.equal(style.aspectRatio, media[index].width / media[index].height);
      });
    }
  }
});

test('video first render uses metadata or cached dimensions without a guessed frame', () => {
  const r = createRenderer();
  const Video = r.load('app/components/PostVideo.jsx').default;
  const { rememberVideoAspect, resolveVideoAspect } = r.load('app/src/lib/videoAspect.js');
  const render = props => renderToStaticMarkup(r.React.createElement(Video, { uri: 'portrait.mp4', ...props }));
  const pending = render({});
  assert.match(pending, /Video yükleniyor/);
  assert.doesNotMatch(pending, /aspect-ratio:/);
  assert.match(render({ width: 1080, height: 1920 }), /aspect-ratio:0.5625/);
  rememberVideoAspect('portrait.mp4', 1080, 1920);
  const cached = render({});
  assert.match(cached, /aspect-ratio:0.5625/);
  assert.doesNotMatch(cached, /Video yükleniyor/);
  assert.equal(resolveVideoAspect('another.mp4'), null);
  assert.equal(rememberVideoAspect('invalid.mp4', Infinity, 1920), null);
  assert.equal(resolveVideoAspect('invalid.mp4', 0, 0), null);
  assert.match(render({ uri: 'landscape.mp4', width: 1920, height: 1080 }), /aspect-ratio:1.7777777777777777/);
});

test('decoded video dimensions override square post metadata and determine frame height', () => {
  const r = createRenderer();
  const Video = r.load('app/components/PostVideo.jsx').default;
  const { rememberVideoAspect } = r.load('app/src/lib/videoAspect.js');
  const uri = 'https://example.test/square-thumbnail-portrait-video.mp4';
  rememberVideoAspect(uri, 1080, 1920);
  const html = renderToStaticMarkup(r.React.createElement(Video, {
    uri, width: 400, height: 400, style: { width: 180, height: 180 },
  }));
  const videoStyle = html.match(/style="([^"]*aspect-ratio:0\.5625[^"]*)"/)?.[1];
  assert.ok(videoStyle);
  assert.match(videoStyle, /height:320px/);
  assert.match(videoStyle, /width:180px/);
});

test('post videos in lists and detail start at the avatar edge and end 10 dp from the screen edge', () => {
  for (const [viewport, avatarRight] of [[320, 54], [390, 58], [768, 112]]) {
    const width = viewport - avatarRight - 10;
    const r = createRenderer(viewport);
    const Card = r.load('app/components/FeedPostCard.jsx').default;
    for (const detail of [false, true]) {
      for (const [field, videoWidth, videoHeight] of [['video_path', 900, 1600], ['video_url', 1600, 900]]) {
        const html = renderToStaticMarkup(r.React.createElement(Card, {
          detail,
          post: { ...fixture, caption: 'Video açıklaması', [field]: 'clip.mp4', video_width: videoWidth, video_height: videoHeight },
        }));
        const style = html.match(/style="([^"]*aspect-ratio:[^"]*)"/)?.[1];
        assert.ok(style);
        assert.ok(style.split(';').includes(`width:${width}px`));
        assert.ok(style.split(';').includes(`height:${width / (videoWidth / videoHeight)}px`));
        assert.ok(style.split(';').includes('margin-left:-10px'));
        assert.match(html, /Videoyu oynat/);
        assert.doesNotMatch(html, /Videoyu tam ekran/);
        assert.ok(html.indexOf('Video açıklaması') < html.indexOf('Videoyu oynat'));
      }
    }
  }
});

test('tapping a post video starts inline playback without opening the viewer or post detail', () => {
  const played = [];
  const r = createRenderer(390, 'Açık', {
    '../src/lib/visiblePostVideo': {
      registerPostVideo: () => () => {},
      selectPostVideo: ref => played.push(ref),
    },
  });
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  renderToStaticMarkup(r.React.createElement(Card, {
    post: { ...fixture, video_url: 'clip.mp4', video_width: 1600, video_height: 900 },
  }));
  let propagationStopped = false;
  const button = r.interactions.find(item => item.accessibilityLabel === 'Videoyu oynat');
  button.onPress({ stopPropagation: () => { propagationStopped = true; } });
  assert.equal(played.length, 1);
  assert.equal(propagationStopped, true);
  assert.deepEqual(r.calls, []);
});

test('a manually selected video takes over inline playback until it scrolls away', () => {
  const r = createRenderer(390, 'Açık', {
    'react-native': {
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      Dimensions: { get: () => ({ width: 390, height: 844 }) },
    },
  });
  const { registerPostVideo, selectPostVideo } = r.load('app/src/lib/visiblePostVideo.js');
  const active = new Set();
  const track = name => playing => playing ? active.add(name) : active.delete(name);
  const frame = readY => ({ current: { measureInWindow: callback => callback(60, readY(), 300, 180) } });
  let secondTop = 710;
  const first = frame(() => 320);
  const second = frame(() => secondTop);
  const removeFirst = registerPostVideo(first, track('first'));
  const removeSecond = registerPostVideo(second, track('second'));
  try {
    assert.deepEqual([...active], ['first']);
    selectPostVideo(second);
    assert.deepEqual([...active], ['second']);
    registerPostVideo(frame(() => 900), track('outside'))();
    assert.deepEqual([...active], ['second']);
    secondTop = 900;
    registerPostVideo(frame(() => 900), track('outside'))();
    assert.deepEqual([...active], ['first']);
  } finally {
    removeFirst();
    removeSecond();
  }
});

test('feed video does not reserve a photo slot for its duplicate media entry', () => {
  const r = createRenderer();
  const Card = r.load('app/components/FeedPostCard.jsx').default;
  const path = 'storage/posts_video/clip.mp4';
  const video = { ...fixture, video_path: path, video_width: 1920, video_height: 1080 };
  const render = media => renderToStaticMarkup(r.React.createElement(Card, { post: { ...video, media } }));

  const videoOnly = render([{ path }]);
  assert.match(videoOnly, /Videoyu oynat/);
  assert.doesNotMatch(videoOnly, /Görseli aç/);
  assert.match(videoOnly, /Beğen/);

  const withPhoto = render([{ path: 'https://example.test/' + path }, { path: 'photo.jpg', width: 1200, height: 800 }]);
  assert.match(withPhoto, /Görseli aç/);
  const photo = r.interactions.find(item => item.accessibilityLabel === 'Görseli aç');
  assert.equal(r.RN.StyleSheet.flatten(photo.style).aspectRatio, 1.5);
  assert.doesNotMatch(withPhoto, /Görsel 2/);
});
