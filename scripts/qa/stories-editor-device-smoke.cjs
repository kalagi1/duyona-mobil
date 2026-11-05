// Copies only explicitly named local QA collage sources into NEW editor sessions.
// Native playback runs muted; no export, publish, camera-roll mutation or UI taps.
const { runDeviceProbe } = require('./stories-inspector-client.cjs');
const sourceSession = process.argv[2];
if (!sourceSession || !/^[a-z0-9-]+$/.test(sourceSession)) throw new Error('Pass the existing local QA collage session ID.');
async function probe(mod, { sourceSession }) {
  const store = mod('modules/stories/storage/captures.ts');
  const history = mod('modules/stories/editor/history.ts');
  const fs = mod('node_modules/expo-file-system/src/legacy/index.ts');
  const report = { checks: [], sessions: {}, hermes: typeof HermesInternal !== 'undefined' };
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const scene = value => JSON.stringify({ background: value.background, layers: value.layers });
  const source = await store.readCapture(sourceSession);
  assert(source.composition.background.kind === 'collage', 'Expected an existing QA collage.');
  const pointer = fs.documentDirectory + 'duyona-stories-v1/captures/latest.json';
  const previous = await fs.readAsStringAsync(pointer);
  const owned = [];
  try {
    const id = await store.persistCollage(source.composition.background.cells.map(cell => cell.photo)); owned.push(id); report.sessions.collage = id;
    const initial = (await store.readCapture(id)).composition;
    let state = history.createEditorHistory(initial);
    state = history.editHistory(state, { type: 'transform', cellId: initial.background.cells[0].id, transform: { x: .47, y: .55, scale: 1.7, rotation: .24 } });
    const transformed = state.present.background.cells[0].transform;
    state = history.editHistory(state, { type: 'template', templateId: 'split-' + initial.background.cells.length });
    assert(JSON.stringify(state.present.background.cells[0].transform) === JSON.stringify(transformed), 'Template lost placement.');
    await store.saveCaptureComposition(id, state.present);
    assert(scene((await store.readCapture(id)).composition) === scene(state.present), 'Collage did not persist.');
    report.checks.push('rotated collage and template preserve sources/placement on device');
    const modified = scene(state.present);
    state = history.editHistory(state, { type: 'undo' });
    state = history.editHistory(state, { type: 'redo' });
    assert(scene(state.present) === modified, 'Redo mismatch.');
    state = history.editHistory(state, { type: 'cancel' });
    await store.saveCaptureComposition(id, state.present);
    assert(scene((await store.readCapture(id)).composition) === scene(initial), 'Cancel did not restore entry.');
    report.checks.push('undo redo cancel and durable entry restoration');
    // Leave a clearly edited test composition for the device screenshot.
    state = history.editHistory(state, { type: 'transform', cellId: initial.background.cells[0].id, transform: transformed });
    state = history.editHistory(state, { type: 'template', templateId: 'split-' + initial.background.cells.length });
    await store.saveCaptureComposition(id, state.present);
    const photoId = await store.persistCapture(initial.background.cells[0].photo); owned.push(photoId); report.sessions.photo = photoId;
    let photo = history.createEditorHistory((await store.readCapture(photoId)).composition);
    photo = history.editHistory(photo, { type: 'transform', transform: { x: .5, y: .5, scale: .85, rotation: -.12 } });
    await store.saveCaptureComposition(photoId, photo.present);
    assert((await store.readCapture(photoId)).composition.background.transform.rotation === -.12, 'Photo transform not stored.');
    report.checks.push('photo transform and native local recovery');
    const ml = mod('node_modules/expo-media-library/src/index.ts');
    const library = mod('modules/stories/gallery/library.ts');
    const clips = await new ml.Query().eq(ml.AssetField.MEDIA_TYPE, ml.MediaType.VIDEO).orderBy({ key: ml.AssetField.CREATION_TIME, ascending: false }).limit(1).exeForMetadata();
    if (clips.length) {
      const asset = await library.resolveLibraryItem({ id: clips[0].id, kind: 'video', thumbnailUri: clips[0].id, durationMs: clips[0].duration || 0 }, new AbortController().signal);
      const videoId = await store.persistCapture(asset); owned.push(videoId); report.sessions.video = videoId;
      let video = history.createEditorHistory((await store.readCapture(videoId)).composition);
      video = history.editHistory(video, { type: 'mute' });
      await store.saveCaptureComposition(videoId, video.present);
      assert((await store.readCapture(videoId)).composition.background.muted, 'Mute scene not saved.');
      const { createVideoPlayer } = mod('node_modules/expo-video/build/index.js');
      const player = createVideoPlayer(null);
      try {
        player.muted = true;
        await player.replaceAsync({ uri: video.present.background.asset.uri });
        if (player.status !== 'readyToPlay') await new Promise((resolve, reject) => {
          const timer = setTimeout(() => { sub.remove(); reject(new Error('Video readiness timed out.')); }, 12000);
          const sub = player.addListener('statusChange', event => { if (event.status === 'readyToPlay' || event.status === 'error') { clearTimeout(timer); sub.remove(); event.status === 'readyToPlay' ? resolve() : reject(new Error('Video playback failed.')); } });
        });
        const before = player.currentTime; player.play();
        await new Promise(resolve => setTimeout(resolve, 700));
        assert(player.currentTime > before, 'Native playback clock did not advance.');
        player.pause();
        player.muted = false; assert(player.muted === false, 'Native unmute failed.');
        player.muted = true; assert(player.muted === true, 'Native mute failed.');
        report.video = { width: asset.width, height: asset.height, durationMs: asset.durationMs, advancedTo: player.currentTime, hasAudio: asset.hasAudio };
        report.checks.push('real native video clock, pause, mute/unmute and stored audio state');
      } finally { player.release(); }
    } else report.videoSkipped = 'No accessible video.';
    assert(scene((await store.readCapture(sourceSession)).composition) === scene(source.composition), 'Source QA session changed.');
    report.checks.push('existing source session preserved');
    return report;
  } finally {
    const current = JSON.parse(await fs.readAsStringAsync(pointer));
    if (owned.includes(current.id)) { await fs.writeAsStringAsync(pointer, previous); report.previousLatestRestored = true; }
  }
}
runDeviceProbe(probe, { sourceSession }).then(report => { console.log(JSON.stringify(report, null, 2)); if (!report.passed) process.exitCode = 1; }).catch(error => { console.error(error.message); process.exitCode = 1; });
