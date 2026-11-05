const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');

// Native boundaries are mocked. Execute the actual picker JSX and its event
// handlers with persistent hook state, then inspect rendered props and handoff.
function picker(width = 390, remaining = 10, { realPreview = false, height = 844, dark = false, reduceMotion = false } = {}) {
  const effects = [], buttons = [], lists = [], alerts = [], delivered = [], albumCalls = [];
  const instances = new Map();
  let slots = [], cursor = 0, libraryAssets = [photo('a'), video('b'), photo('c')], permission = { granted: true };
  let resolves = 0, cameraCalls = 0, closeCalls = 0, accessCallback;
  const scrollCalls = [], animations = [];
  const backActionRef = {current:null};
  const videoPlayer={muted:false,playCalls:0,pauseCalls:0,play(){this.playCalls++;},pause(){this.pauseCalls++;}};
  const equal=(a,b)=>a && b && a.length===b.length && a.every((v,i)=>Object.is(v,b[i]));
  const hooks = {
    ...React,
    memo: fn => fn,
    useState(initial) { const storage=slots; const index = cursor++; if (!(index in storage)) storage[index] = typeof initial === 'function' ? initial() : initial; return [storage[index], next => { storage[index] = typeof next === 'function' ? next(storage[index]) : next; }]; },
    useReducer(reducer, initial) { const [state, set] = hooks.useState(initial); return [state, action => set(previous => reducer(previous, action))]; },
    useRef(initial) { const [ref] = hooks.useState(() => ({ current: initial })); return ref; },
    useMemo(fn, deps) { const i=cursor++; if (!slots[i] || !equal(slots[i].deps,deps)) slots[i]={deps,value:fn()}; return slots[i].value; },
    useCallback(fn, deps) { return hooks.useMemo(()=>fn,deps); },
    useEffect(fn, deps) { const i=cursor++; if (!slots[i] || !equal(slots[i].deps,deps)) { const previous=slots[i], current={deps}; slots[i]=current; effects.push(()=>{previous?.cleanup?.(); current.cleanup=fn();}); } },
  };
  const library = {
    permission,
    albums: [{ id: '__recent', title: 'Son eklenenler', assetCount: 3 }, { id: 'other', title: 'Kamera', assetCount: 1 }],
    album: { id: '__recent', title: 'Son eklenenler' },
    assets: libraryAssets,
    selectAlbum: next => { albumCalls.push(next.id); library.album = next; library.assets = [photo('c')]; },
    retry() {}, refresh() {}, manageAccess() {}, loadMore() {},
  };
  const native = {
    AccessibilityInfo: { isReduceMotionEnabled: async () => reduceMotion, addEventListener: () => ({ remove() {} }) }, View: 'View', Modal: 'Modal', AppState:{addEventListener:()=>({remove(){}})}, Text: 'Text', Pressable: 'Pressable', ActivityIndicator: 'ActivityIndicator',
    FlatList: props => { lists.push(props); if(props.ref) props.ref.current={scrollToOffset: options=>scrollCalls.push(options),scrollToEnd: options=>scrollCalls.push({end:true,...options})}; return React.createElement('FlatList', null, props.data.map((item, index) => React.createElement(React.Fragment, { key: item.id }, props.renderItem({ item, index }))), props.ListFooterComponent); },
    StyleSheet: { create: s => s, absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, absoluteFill: { position: 'absolute' } },
    useWindowDimensions: () => ({ width, height }),
    Animated: { View: 'AnimatedView', Value: class { constructor(value){this.value=value;} setValue(value){this.value=value;} interpolate(options){return options;} }, timing(value, options){ animations.push(options); return {start(){value.value=options.toValue;},stop(){options.stopped=true;}}; } },
    Alert: { alert: (...args) => alerts.push(args) },
    BackHandler: { addEventListener: () => ({ remove() {} }) }, Linking: { openSettings: async () => {} },
  };
  const mediaApi = { cover: async () => null, accessibleIds: async assets => assets.map(a=>a.id), permission: async () => library.permission, resolve: async (asset, order) => { resolves++; return { ...asset, uri: `file:///actual/${asset.id}`, selectionOrder: order }; } };
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const code = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }).code;
    const mod = { exports: {} };
    const req = name => {
      if (name === 'react') return hooks;
      if (name === 'react-native') return native;
      if (name.endsWith('/feedback/store')) return { Alert: native.Alert };
      if (name.endsWith('/AppModal')) return { __esModule: true, default: props => React.createElement('Modal', props, props.children) };
      if (name === 'expo-video') return {VideoView:'VideoView',useVideoPlayer:()=>videoPlayer};
      if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
      if (name.endsWith('/theme/feedAppearance')) return { useFeedAppearance: () => dark ? {background:'#151719',surface:'#202326',text:'#F1F3F5',secondary:'#BBC3CC',border:'#34393F'} : {background:'#FFFFFF',surface:'#FFFFFF',text:'#111827',secondary:'#64748B',border:'#E5E7EB'} };
      if (name === 'expo-image') return { Image: 'Image' };
      if (name === '@expo/vector-icons') return { Ionicons: 'Icon' };
      if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }) };
      if (name.endsWith('/useStoryMediaLibrary')) return { __esModule: true, default: cb => {accessCallback=cb;return library;}, storyMediaLibrary: mediaApi };
      if (name.endsWith('/StoryMediaPreview') && realPreview) return load(path.resolve('modules/stories/media-picker/StoryMediaPreview.jsx'));
      if (name.endsWith('/StoryMediaPreview')) return { __esModule: true, default: props => React.createElement('Preview', props) };
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name) + '.js');
      return require(name);
    };
    vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(req, mod, mod.exports);
    cache.set(file, mod.exports);
    return mod.exports;
  }
  const Gallery = load(path.resolve('modules/stories/components/StoryGallery.jsx')).default;
  let tree, live, active = true;
  function expand(element, location = 'root') {
    if (!element || typeof element !== 'object') return element;
    if (Array.isArray(element)) return element.map((child,i)=>expand(child,`${location}/${child?.key ?? i}`));
    if (typeof element.type === 'function') {
      const key=`${location}:${element.type.name}:${element.key ?? ''}`;
      live.add(key);
      if (!instances.has(key)) instances.set(key,[]);
      const parentSlots=slots, parentCursor=cursor; slots=instances.get(key);cursor=0;
      const result=element.type(element.props);
      slots=parentSlots;cursor=parentCursor;
      return expand(result,`${key}/render`);
    }
    if (element.type === React.Fragment) return expand(element.props.children,location);
    if (element.type === 'Pressable') buttons.push(element.props);
    return { type: element.type, props: element.props, children: expand(element.props?.children,`${location}/children`) };
  }
  function render() {
    live=new Set(); cursor = 0; effects.length = 0; buttons.length = 0; lists.length = 0;
    tree = expand(React.createElement(Gallery, { remaining, active, backActionRef, onSelect: items => delivered.push(items), onCamera: () => cameraCalls++, onClose: () => closeCalls++ }));
    for (const [key, storage] of instances) if (!live.has(key)) { for (const slot of storage) slot?.cleanup?.(); instances.delete(key); }
    for (const effect of effects.splice(0)) effect();
    return tree;
  }
  function button(label) { const result = buttons.find(p => p.accessibilityLabel === label); assert.ok(result, label); return result; }
  function walk(tree, type, found = []) { if (Array.isArray(tree)) tree.forEach(t => walk(t, type, found)); else if (tree && typeof tree === 'object') { if (tree.type === type) found.push(tree); walk(tree.children, type, found); } return found; }
  render();
  return { backActionRef, setActive(value){active=value;}, render, button, buttons, lists, alerts, delivered, library, mediaApi, videoPlayer, albumCalls, scrollCalls, animations, notify: (...args)=>accessCallback(...args), get resolves() { return resolves; }, get cameraCalls() { return cameraCalls; }, find: type => walk(tree, type) };
}
const photo = id => ({ id, uri: `ph://${id}`, mediaType: 'photo', duration: 0 });
const video = id => ({ ...photo(id), mediaType: 'video', duration: 12 });

test('grid uses three 4:5 columns at compact, normal and large phone widths; empty Continue is disabled', () => {
  for (const width of [320, 390, 430]) {
    const r = picker(width);
    assert.equal(r.lists[0].numColumns, 3);
    const camera = r.button('Kamerayı aç');
    assert.equal(camera.style[1].width, (width - 4) / 3);
    assert.equal(camera.style[1].height, camera.style[1].width * 5 / 4);
    assert.equal(r.lists[0].getItemLayout(null, 3).offset, (camera.style[1].height + 2) * 3);
    assert.equal(r.buttons.some(p => p.accessibilityLabel === 'Seçili medyalarla devam et'), false);
    camera.onPress(); assert.equal(r.cameraCalls, 1);
    assert.equal(r.resolves, 0);
  }
});
test('single taps open preview directly; Edit hands off once without a gallery confirmation', async () => {
  for (const label of ['Fotoğraf', 'Video']) {
    const r = picker();
    r.lists[0].onScroll({nativeEvent:{contentOffset:{y:520}}});
    r.button(label).onPress(); r.render();
    assert.equal(r.delivered.length, 0);
    assert.ok(r.button(`${label}, 1. seçili`));
    assert.equal(r.find('Preview')[0].props.inline,true);
    assert.equal(r.lists.some(l => l.horizontal), false);
    assert.equal(r.buttons.some(p => p.accessibilityLabel === 'Seçili medyalarla devam et'), false);
    r.find('Preview')[0].props.onClose(); r.render();
    assert.equal(r.scrollCalls.length, 0);
    r.button(`${label}, 1. seçili`).onPress(); r.render();
    const edit = r.find('Preview')[0].props.onChoose;
    await Promise.all([edit(), edit()]);
    assert.equal(r.delivered.length, 1);
    assert.equal(r.delivered[0][0].id, label === 'Video' ? 'b' : 'a');
    assert.equal(r.delivered[0][0].selectionOrder, 1);
  }
});
test('mixed multi selections survive album switches and Continue hands off once in tap order', async () => {
  const r = picker();
  r.button('Çoklu seçim').onPress(); r.render();
  r.button('Video').onPress(); r.render();
  r.button('Fotoğraf').onPress(); r.render();
  r.button('Albüm seç').onPress(); r.render();
  r.button('Albüm: Kamera').onPress();
  r.render();
  assert.deepEqual(r.albumCalls, ['other']);
  assert.ok(r.button('1. seçimi kaldır')); assert.ok(r.button('2. seçimi kaldır'));
  const finish = r.button('Seçili medyalarla devam et').onPress;
  await Promise.all([finish(), finish()]);
  assert.equal(r.delivered.length, 1);
  assert.deepEqual(r.delivered[0].map(a => a.id), ['b', 'a']);
  assert.deepEqual(r.delivered[0].map(a => a.selectionOrder), [1, 2]);
});
test('switching back to single selection asks before removing any choices', () => {
  const r = picker();
  r.button('Çoklu seçim').onPress(); r.render();
  r.button('Fotoğraf').onPress(); r.render();
  r.button('Video').onPress(); r.render();
  r.button('Çoklu seçim').onPress(); r.render();
  assert.ok(r.button('2. seçimi kaldır'));
  const actions = r.alerts.at(-1)[2];
  actions.find(a => a.text === 'Tekli seçime geç').onPress(); r.render();
  assert.ok(r.button('Fotoğraf, 1. seçili'));
  assert.ok(!r.lists.some(l => l.horizontal));
});
test('denied permissions render access guidance and camera without any media thumbnails', () => {
  const r = picker(); r.library.permission = { granted: false, canAskAgain: false }; r.render();
  assert.equal(r.lists.length, 0);
  assert.equal(r.find('Image').length, 0);
  assert.ok(r.button('Kamerayı aç'));
});

test('revoked permissions block Continue before resolving any selected original', async () => {
  const r = picker();
  r.button('Fotoğraf').onPress(); r.render();
  r.library.permission = { granted: false };
  await r.find('Preview')[0].props.onChoose();
  assert.equal(r.resolves, 0);
  assert.equal(r.delivered.length, 0);
  assert.match(r.alerts.at(-1)[1], /izinlerini/);
});
test('a failed cloud download never delivers a partial sequence and allows retry', async () => {
  const r = picker();
  r.button('Çoklu seçim').onPress(); r.render();
  r.button('Fotoğraf').onPress(); r.render();
  r.button('Video').onPress(); r.render();
  const resolve = r.mediaApi.resolve;
  r.mediaApi.resolve = async (asset, order) => {
    if (asset.mediaType === 'video') throw Error('iCloud indirmesi tamamlanamadı');
    return resolve(asset, order);
  };
  await r.button('Seçili medyalarla devam et').onPress();
  assert.equal(r.delivered.length, 0);
  assert.match(r.alerts.at(-1)[1], /iCloud/);
  r.mediaApi.resolve = resolve;
  r.render();
  await r.button('Seçili medyalarla devam et').onPress();
  assert.equal(r.delivered.length, 1);
  assert.deepEqual(r.delivered[0].map(a => a.id), ['a', 'b']);
});

test('multi tap toggles immediately and long press previews without mutating selection', () => {
  const r=picker(); r.button('Çoklu seçim').onPress(); r.render();
  r.button('Video').onPress(); r.render();
  r.button('Fotoğraf').onPress(); r.render();
  assert.equal(r.find('Preview').length,0);
  r.button('Video, 1. seçili').onLongPress(); r.render();
  assert.equal(r.find('Preview')[0].props.onChoose,undefined);
  r.find('Preview')[0].props.onClose(); r.render();
  r.button('Video, 1. seçili').onPress(); r.render();
  assert.ok(r.button('Fotoğraf, 1. seçili'));
});
test('album menu animates with native driver, bounds visible rows and resets scroll on album change',()=>{
  const r=picker(); r.button('Albüm seç').onPress(); r.render();
  assert.ok(r.animations.some(a=>a.toValue===1 && a.useNativeDriver && a.duration===180));
  const menu=r.lists.find(l=>l.data===r.library.albums);
  assert.equal(menu.initialNumToRender,8);
  assert.equal(menu.windowSize,3);
  r.button('Albüm: Kamera').onPress(); r.render();
  assert.deepEqual(r.scrollCalls.at(-1),{offset:0,animated:false});
});
test('metadata refresh restores the visible row while retaining selection and view modes',async()=>{
  const r=picker(); r.button('Çoklu seçim').onPress(); r.render();
  r.button('Video').onPress(); r.render();
  const grid=r.lists[0];
  grid.onScroll({nativeEvent:{contentOffset:{y:145}}});
  grid.onViewableItemsChanged({viewableItems:[{isViewable:true,item:photo('c')}]});
  await r.notify(r.library.permission,{type:'before-update',reset:false});
  r.library.assets=[photo('new'),...r.library.assets];
  r.library.contentUpdate={version:1,reset:false}; r.render();
  assert.ok(r.button('Video, 1. seçili'));
  assert.ok(r.scrollCalls.at(-1).offset>0);
});
test('limited access retains permitted selections in order and removes revoked preview',async()=>{
  const r=picker();r.button('Çoklu seçim').onPress();r.render();
  r.button('Video').onPress();r.render();r.button('Fotoğraf').onPress();r.render();
  r.button('Video, 1. seçili').onLongPress();r.render();
  r.mediaApi.accessibleIds=async()=>['a'];
  r.library.permission={granted:false,accessPrivileges:'limited'};
  await r.notify(r.library.permission,{type:'access',reset:true});r.render();
  assert.equal(r.find('Preview').length,0);
  assert.ok(r.button('Fotoğraf, 1. seçili'));
  assert.equal(r.lists.find(l=>l.horizontal).data.length,1);
});

test('actual photo preview requires resolved media before Edit hands off to the editor',async()=>{
  const r=picker(390,10,{realPreview:true});
  r.button('Fotoğraf').onPress();r.render();
  assert.equal(r.button('Düzenle').disabled,true);
  await new Promise(resolve=>setImmediate(resolve));r.render();
  assert.equal(r.button('Düzenle').disabled,false);
  await r.button('Düzenle').onPress();r.render();
  assert.equal(r.delivered[0][0].id,'a');
});
test('actual video preview exposes native playback controls and a working sound toggle',async()=>{
  const r=picker(390,10,{realPreview:true});
  const resolve=r.mediaApi.resolve;
  r.mediaApi.resolve=async(...args)=>({...await resolve(...args),type:'video'});
  r.button('Video').onPress();r.render();
  await new Promise(done=>setImmediate(done));r.render();
  assert.equal(r.find('VideoView')[0].props.nativeControls,true);
  assert.equal(r.find('VideoView')[0].props.surfaceType,'textureView');
  assert.ok(r.videoPlayer.playCalls>0);
  r.button('Sesi kapat').onPress();r.render();
  assert.equal(r.videoPlayer.muted,true);assert.ok(r.button('Sesi aç'));
});

test('photo-only and video-only multi selections renumber immediately after toggling', async () => {
  for (const mediaType of ['photo', 'video']) {
    const r = picker();
    r.library.assets = [1,2,3].map(id => ({...photo(String(id)),mediaType})); r.render();
    r.button('Çoklu seçim').onPress(); r.render();
    const label = mediaType === 'video' ? 'Video' : 'Fotoğraf';
    for (let i=0;i<3;i++) { r.button(label).onPress(); r.render(); }
    r.button(`${label}, 2. seçili`).onPress(); r.render();
    assert.deepEqual(r.lists.find(l=>l.horizontal).data.map(a=>a.id), ['1','3']);
    assert.ok(r.button(`${label}, 2. seçili`));
    await r.button('Seçili medyalarla devam et').onPress();
    assert.deepEqual(r.delivered[0].map(a=>a.selectionOrder),[1,2]);
  }
});
test('dropdown stays compact on small and large screens and gallery follows app dark preference', () => {
  for (const height of [568,932]) {
    const r=picker(320,10,{height,dark:true});
    assert.equal(r.find('View')[0].props.style[0].backgroundColor, '#23211F');
    assert.equal(r.find('StatusBar')[0].props.style,'light');
    r.button('Albüm seç').onPress();r.render();
    const menu=r.find('AnimatedView')[1].props.style;
    assert.ok(menu[1].maxHeight<=320 && menu[1].maxHeight<height/2);
  }
});
test('limited access still displays thumbnails and the access management action', () => {
  const r=picker();r.library.permission={granted:false,accessPrivileges:'limited'};r.render();
  assert.ok(r.find('Image').length>0);
  assert.ok(r.find('Text').some(n=>n.props.children==='Yalnızca izin verdiğin medyalar · Erişimi düzenle'));
});

test('zero remaining slots still allow closing preview and do not expose an editor action', () => {
  const r=picker(390,0);r.button('Fotoğraf').onPress();r.render();
  assert.equal(r.find('Preview')[0].props.onChoose,undefined);
  assert.equal(!!r.find('Preview')[0].props.busy,false);
  r.find('Preview')[0].props.onClose();r.render();
  assert.equal(r.find('Preview').length,0);
});

test('rapid single taps select the latest asset and cancel stale animation and media resolutions', async () => {
  const r=picker(390,10,{realPreview:true});
  const pending=new Map();
  r.mediaApi.resolve=asset=>new Promise((resolve,reject)=>pending.set(asset.id,{resolve,reject}));
  r.button('Fotoğraf').onPress(); r.render();
  const first=r.animations.at(-1);
  assert.ok(first && first.useNativeDriver);
  assert.equal(r.find('Modal').length,0);
  assert.ok(r.find('Image').some(n=>n.props.source.uri==='ph://a'));
  r.button('Video').onPress(); r.render();
  assert.equal(first.stopped,true);
  r.find('Image').find(n=>n.props.testID==='story-preview-candidate').props.onLoad(); r.render();
  r.buttons.filter(p=>p.accessibilityLabel==='Fotoğraf').at(-1).onPress(); r.render();
  assert.ok(r.button('Fotoğraf, 1. seçili'));
  assert.equal(r.find('Modal').length,0);
  r.find('Image').find(n=>n.props.testID==='story-preview-candidate').props.onLoad(); r.render();
  pending.get('c').resolve({...photo('c'),uri:'file:///current-c',type:'image'});
  await new Promise(done=>setImmediate(done));r.render();
  pending.get('a').resolve({...photo('a'),uri:'file:///stale-a',type:'image'});
  pending.get('b').reject(Error('stale video error'));
  await new Promise(done=>setImmediate(done));r.render();
  assert.equal(r.find('VideoView').length,0);
  assert.deepEqual(r.find('Image').filter(n=>n.props.source.uri.startsWith('file:')).map(n=>n.props.source.uri),['file:///current-c']);
  assert.ok(!r.find('Text').some(n=>n.props.children==='stale video error'));
  assert.equal(r.button('Düzenle').disabled,false);
  assert.equal(r.animations.slice(1).filter(a=>a.duration===180 && !a.stopped).length,1);
});
test('video keeps its own poster until the first decoded frame is ready', async () => {
  const r=picker(390,10,{realPreview:true});
  const resolve=r.mediaApi.resolve;
  r.mediaApi.resolve=async(...args)=>({...await resolve(...args),type:'video'});
  r.button('Video').onPress();r.render();
  assert.equal(r.find('Modal').length,0);
  assert.equal(r.find('Image').filter(n=>n.props.source.uri==='ph://b').length,2);
  await new Promise(done=>setImmediate(done));r.render();
  assert.equal(r.find('Image').filter(n=>n.props.source.uri==='ph://b').length,2);
  r.find('VideoView')[0].props.onFirstFrameRender();r.render();
  assert.equal(r.find('Image').filter(n=>n.props.source.uri==='ph://b').length,1);
});
test('editor handoff and gallery reactivation keep the album and scroll but clear consumed selection', async () => {
  const r=picker();
  r.button('Albüm seç').onPress();r.render();r.button('Albüm: Kamera').onPress();r.render();
  r.lists[0].onScroll({nativeEvent:{contentOffset:{y:520}}});
  r.button('Fotoğraf').onPress();r.render();
  await r.find('Preview')[0].props.onChoose();r.render();
  r.setActive(false);r.render();
  assert.equal(r.find('Preview').length,0);
  assert.equal(r.find('StatusBar').length,0);
  assert.equal(r.backActionRef.current,null);
  r.lists[0].onScroll({nativeEvent:{contentOffset:{y:0}}});
  r.setActive(true);r.render();r.lists[0].onLayout();
  assert.deepEqual(r.scrollCalls.at(-1),{offset:520,animated:false});
  assert.equal(r.library.album.id,'other');
  assert.ok(!r.buttons.some(p=>p.accessibilityState?.selected && p.accessibilityLabel?.startsWith('Fotoğraf')));
  assert.equal(r.delivered.length,1);
});
test('inline preview closes on hardware back before the host handles navigation', () => {
  const r=picker();r.button('Fotoğraf').onPress();r.render();
  assert.equal(r.backActionRef.current(),true);r.render();
  assert.equal(r.find('Preview').length,0);
  assert.equal(r.backActionRef.current(),false);
  assert.ok(r.button('Fotoğraf, 1. seçili'));
});
test('switching to multi removes the inline preview and retains the instant single choice', () => {
  const r=picker();r.button('Video').onPress();r.render();
  r.button('Çoklu seçim').onPress();r.render();
  assert.equal(r.find('Preview').length,0);
  assert.deepEqual(r.lists.find(l=>l.horizontal).data.map(a=>a.id),['b']);
  r.button('Fotoğraf').onPress();r.render();
  assert.deepEqual(r.lists.find(l=>l.horizontal).data.map(a=>a.id),['b','a']);
  r.button('Video, 1. seçili').onLongPress();r.render();
  assert.equal(r.find('Preview')[0].props.inline,undefined);
  assert.equal(r.find('Preview')[0].props.onChoose,undefined);
});

test('cell origin is forwarded instantly without measuring or resolving the original', () => {
  const r=picker();
  r.button('Fotoğraf').onPress({nativeEvent:{pageX:150,pageY:400,locationX:20,locationY:30}});r.render();
  const preview=r.find('Preview')[0].props;
  assert.deepEqual(preview.origin,{x:130,y:370,width:(390-4)/3,height:(390-4)/3*5/4});
  assert.equal(r.resolves,0);
  assert.equal(preview.asset.id,'a');
});
test('latest thumbnail wins; previous media stays mounted until replacement is ready, without overlapping stages', async () => {
  const r=picker(390,10,{realPreview:true});
  r.button('Fotoğraf').onPress();r.render();
  await new Promise(done=>setImmediate(done));r.render();
  r.button('Video').onPress();r.render();
  const stale=r.find('Image').find(n=>n.props.testID==='story-preview-candidate').props.onLoad;
  assert.equal(r.find('AnimatedView').filter(n=>n.props.testID?.startsWith('story-preview-stage-')).length,1);
  assert.ok(r.find('AnimatedView').some(n=>n.props.testID==='story-preview-stage-a'));
  r.buttons.filter(p=>p.accessibilityLabel==='Fotoğraf').at(-1).onPress();r.render();
  stale();r.render();
  assert.ok(r.find('AnimatedView').some(n=>n.props.testID==='story-preview-stage-a'));
  r.find('Image').find(n=>n.props.testID==='story-preview-candidate').props.onLoad();r.render();
  const stages=r.find('AnimatedView').filter(n=>n.props.testID?.startsWith('story-preview-stage-'));
  assert.deepEqual(stages.map(n=>n.props.testID),['story-preview-stage-c']);
});
test('gallery camera visit preserves both the instant selection and scroll anchor', () => {
  const r=picker();
  r.button('Video').onPress();r.render();
  r.lists[0].onScroll({nativeEvent:{contentOffset:{y:640}}});
  r.button('Kamerayı aç').onPress();r.setActive(false);r.render();
  r.lists[0].onScroll({nativeEvent:{contentOffset:{y:0}}});
  r.setActive(true);r.render();r.lists[0].onLayout();
  assert.ok(r.button('Video, 1. seçili'));
  assert.equal(r.find('Preview')[0].props.asset.id,'b');
  assert.deepEqual(r.scrollCalls.at(-1),{offset:640,animated:false});
});
test('pending replacement pauses the old video and returning to it preserves readiness', async () => {
  const r=picker(390,10,{realPreview:true});
  const resolve=r.mediaApi.resolve;
  r.mediaApi.resolve=async(asset,...args)=>({...await resolve(asset,...args),type:asset.mediaType==='video'?'video':'image'});
  r.button('Video').onPress();r.render();
  await new Promise(done=>setImmediate(done));r.render();
  assert.ok(r.videoPlayer.playCalls>0);
  r.button('Fotoğraf').onPress();r.render();
  assert.ok(r.videoPlayer.pauseCalls>0);
  assert.equal(r.button('Düzenle').disabled,true);
  r.button('Video').onPress();r.render();
  assert.equal(r.button('Düzenle').disabled,false);
  assert.equal(r.find('Image').filter(n=>n.props.testID==='story-preview-candidate').length,0);
});
test('reduce-motion preference removes preview animation duration', async () => {
  const r=picker(390,10,{realPreview:true,reduceMotion:true});
  r.button('Fotoğraf').onPress();r.render();
  await new Promise(done=>setImmediate(done));r.render();
  assert.equal(r.animations.at(-1).duration,0);
});
test('real multi preview remains a modal and never changes selection order', async () => {
  const r=picker(390,10,{realPreview:true});
  r.button('Çoklu seçim').onPress();r.render();
  r.button('Video').onPress();r.render();
  r.button('Fotoğraf').onPress();r.render();
  r.button('Video, 1. seçili').onLongPress();r.render();
  assert.equal(r.find('Modal').length,1);
  assert.deepEqual(r.lists.find(l=>l.horizontal).data.map(a=>a.id),['b','a']);
  r.button('Önizlemeyi kapat').onPress();r.render();
  assert.deepEqual(r.lists.find(l=>l.horizontal).data.map(a=>a.id),['b','a']);
});
