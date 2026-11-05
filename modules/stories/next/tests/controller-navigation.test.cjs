const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createLoader, loadNext, document, success, createShell } = require('./runtime.cjs');
const { createComposerController } = loadNext('app/composerController.ts');
const tick = () => new Promise(resolve => setImmediate(resolve));
const edit = (c, doc) => { c.send({ type: 'MEDIA_READY', document: doc }); c.send({ type: 'EDIT_PREVIEW' }); };

test('default controller cannot write drafts, export or publish', () => {
  const c = createComposerController(); edit(c, document());
  for (const type of ['SAVE_DRAFT', 'START_EXPORT']) { c.send({ type }); assert.equal(c.getSnapshot().operation, null); assert.equal(c.getSnapshot().issue, 'unavailable'); }
});
test('controller deduplicates rapid export taps, aborts on background, ignores late results', async () => {
  let resolve, signal, calls = 0;
  const c = createComposerController('camera', { exporter: { export: (_, s) => { calls++; signal = s; return new Promise(r => { resolve = r; }); } } });
  edit(c, document()); c.send({ type: 'START_EXPORT' }); c.send({ type: 'START_EXPORT' }); await tick();
  assert.equal(calls, 1);
  c.send({ type: 'APP_STATE', active: false }); assert.equal(signal.aborted, true);
  c.send({ type: 'APP_STATE', active: true }); resolve([success(document())]); await tick();
  assert.equal(c.getSnapshot().phase, 'EDITOR'); assert.equal(c.getSnapshot().exportResults.length, 0);
});
test('partial export retains verified successes and retries only failed documents', async () => {
  const requested = []; let count = 0;
  const c = createComposerController('camera', { exporter: { export: async documents => {
    requested.push(documents.map(d => d.id)); count++;
    return documents.map(d => count === 1 && d.id === 'b' ? { documentId: d.id, revision: d.revision, status: 'failed', message: 'Disk dolu' } : success(d));
  } } });
  edit(c, document('a')); c.send({ type: 'OPEN_GALLERY' }); edit(c, document('b'));
  c.send({ type: 'START_EXPORT' }); await tick(); assert.equal(c.getSnapshot().phase, 'EDITOR');
  assert.deepEqual(c.getSnapshot().exportResults.map(r => r.status), ['success', 'failed']);
  c.send({ type: 'START_EXPORT' }); await tick();
  assert.deepEqual(requested, [['a', 'b'], ['b']]); assert.equal(c.getSnapshot().phase, 'PUBLISH');
});
test('draft port is single-flight and cancellation blocks late completion', async () => {
  let resolve, signal, calls = 0;
  const c = createComposerController('camera', { drafts: { save: (_, s) => { calls++; signal = s; return new Promise(r => { resolve = r; }); } } });
  edit(c, document()); c.send({ type: 'SAVE_DRAFT' }); c.send({ type: 'SAVE_DRAFT' }); await tick(); assert.equal(calls, 1);
  c.send({ type: 'BACK' }); assert.equal(signal.aborted, true); resolve({}); await tick(); assert.equal(c.getSnapshot().issue, 'interrupted');
});
test('flag is opt-in and development-only; old media and drafts always retain legacy', () => {
  const { storiesNextEnabled, resolveStoryExperience } = loadNext('navigation/featureFlag.ts');
  for (const value of [undefined, '', 'false', '1', 'TRUE']) assert.equal(storiesNextEnabled(true, value), false);
  assert.equal(storiesNextEnabled(false, 'true'), false); assert.equal(storiesNextEnabled(true, 'true'), true);
  assert.equal(resolveStoryExperience(false, {}), 'legacy'); assert.equal(resolveStoryExperience(true, {}), 'next');
  for (const key of ['draft_id', 'camera_uri', 'selected_assets', 'ids', 'story_grid_template']) assert.equal(resolveStoryExperience(true, { [key]: ['existing'] }), 'legacy');
});
test('actual route adapters select legacy by default and opt-in shell without redirects', () => {
  const React = require('react');
  const LegacyStart = () => null, LegacyCreate = () => null, Shell = () => null;
  for (const [development, flag, draft] of [[true, undefined, false], [true, 'true', false], [true, 'true', true], [false, 'true', false]]) {
    const load = createLoader({
      'expo-router': { useLocalSearchParams: () => draft ? { draft_id: 'saved' } : { source: 'gallery' }, Redirect: 'Redirect' },
      '../../modules/stories/StoryStartScreen': { __esModule: true, default: LegacyStart },
      '../../modules/stories/StoryCreateScreen': { __esModule: true, default: LegacyCreate },
      '../../modules/stories/next/app/StoryComposerScreen': { __esModule: true, default: Shell },
    }, { development, flag });
    const next = development && flag === 'true' && !draft;
    for (const [route, old] of [['index.jsx', LegacyStart], ['create.jsx', LegacyCreate]]) {
      const el = load(path.resolve('app/story', route)).default(); assert.ok(React.isValidElement(el)); assert.equal(el.type, next ? Shell : old);
      if (next) assert.equal(el.props.source, 'gallery');
    }
    const explicit = load(path.resolve('app/story/next.tsx')).default();
    if (development && flag === 'true') assert.equal(explicit.type, Shell);
    else { assert.equal(explicit.type, 'Redirect'); assert.equal(explicit.props.href, '/story'); }
  }
});
test('publishing boundary uses only the five protocol paths with encoded keys', () => {
  const { STORY_PUBLISHING_ENDPOINTS: e } = loadNext('publishing/contracts.ts');
  assert.equal(e.capabilities, '/stories/publishing-capabilities'); assert.equal(e.uploads, '/stories/uploads'); assert.equal(e.publish, '/stories/publish');
  assert.equal(e.uploaded('key/space ?'), '/stories/uploads/key%2Fspace%20%3F'); assert.equal(e.receipt('a/b'), '/stories/publications/a%2Fb');
});
test('old camera route is gated without mounting its legacy camera; normal post selection keeps its branch', () => {
  const fs = require('node:fs'), ts = require('typescript');
  for (const enabled of [false, true]) {
    for (const [route, params] of [['app/post/story-camera.jsx', {}], ['app/post/select.jsx', { share_type: 'post' }], ['app/post/select.jsx', { share_type: 'story' }]]) {
      const source = fs.readFileSync(route, 'utf8'), overrides = {};
      for (const { fileName } of ts.preProcessFile(source).importedFiles) overrides[fileName] = {};
      const Shell = () => null;
      Object.assign(overrides, {
        'react': require('react'),
        'react-native': { Dimensions: { get: () => ({ width: 390, height: 844 }) }, StyleSheet: { create: s => s } },
        'expo-router': { useLocalSearchParams: () => params },
        '../../modules/stories/next/app/StoryComposerScreen': { __esModule: true, default: Shell },
        '../../modules/stories/next/navigation/featureFlag': loadNext('navigation/featureFlag.ts', {}, { flag: enabled ? 'true' : undefined }),
      });
      const el = createLoader(overrides)(path.resolve(route)).default();
      if (route.includes('story-camera')) assert.equal(enabled ? el.type === Shell : el.type.name === 'LegacyStoryCameraScreen', true);
      else assert.equal(el.type.name, params.share_type === 'post' ? 'NativePostSelectScreen' : 'StorySelectScreen');
    }
  }
});
test('camera/gallery shell, hardware back and repeated close exit once; background blocks input', () => {
  for (const canGoBack of [true, false]) {
    const h = createShell({ canGoBack });
    try {
      assert.equal(h.find(n => n.type === 'CameraBoundary').length, 1);
      h.foreground(false); h.back(); assert.equal(h.find(n => n.props.testID === 'stories-next-gallery-shell').length, 0);
      h.foreground(true); h.press('Galeriyi aç'); assert.equal(h.find(n => n.props.testID === 'stories-next-gallery-shell').length, 1);
      assert.equal(h.back(), true); assert.equal(h.find(n => n.type === 'CameraBoundary').length, 1);
      h.press('Hikâyeyi kapat'); h.press('Hikâyeyi kapat'); h.back();
      assert.equal(h.calls.back, canGoBack ? 1 : 0); assert.deepEqual(h.calls.replace, canGoBack ? [] : ['/']);
    } finally { h.unmount(); }
  }
});
test('9:16 camera/preview stage fills the screen width with controls overlaid in safe areas', () => {
  const { composerLayout } = loadNext('theme/layout.ts');
  const insets = { top: 59, bottom: 34, left: 0, right: 0 };
  for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390], [768, 1024]]) {
    const g = composerLayout(width, height, insets);
    assert.ok(Math.abs(g.stageWidth / g.stageHeight - 9 / 16) < .00001);
    assert.ok(g.top >= 0); assert.ok(g.stageWidth <= width); assert.ok(g.top + g.stageHeight <= height + .001);
    const h = createShell({ width, height, insets });
    try {
      const stack = h.find(n => n.type === 'StackScreen')[0]; assert.equal(stack.props.options.gestureEnabled, false);
    } finally { h.unmount(); }
  }
});
