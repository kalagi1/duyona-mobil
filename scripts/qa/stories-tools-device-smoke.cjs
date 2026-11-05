// Physical-device API probe. Creates local QA copies, never invokes UI callbacks.
const { runDeviceProbe } = require('./stories-inspector-client.cjs');
async function probe(mod) {
  const store = mod('modules/stories/storage/captures.ts');
  const history = mod('modules/stories/editor/history.ts');
  const tools = mod('modules/stories/editor/tools.ts');
  const search = mod('modules/stories/stickers/search.ts');
  const fs = mod('node_modules/expo-file-system/src/legacy/index.ts');
  if (!fs.documentDirectory.includes('/var/mobile/')) throw new Error('Physical iPhone required');
  const report = { checks: [], sessions: {}, gifConfigured: search.gifConfigured() };
  const assert = (value, message) => { if (!value) throw new Error(message); };
  const pointer = fs.documentDirectory + 'duyona-stories-v1/captures/latest.json';
  const previous = await fs.readAsStringAsync(pointer), owned = [];
  const original = await store.readCapture('mw3eoh3j-1hp97ja3');
  const photo = original.composition.background.cells[0].photo;
  try {
    const lookup = async (kind, q) => { const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 10000); try { return await search.searchStickers(kind, q, controller.signal); } finally { clearTimeout(timer); } };
    const location = await lookup('location', 'Istanbul');
    assert(location.items.length && location.items[0].content.kind === 'location', 'Real geocoding failed');
    report.checks.push('live location API returned real place ID and coordinates');
    let mention;
    try { const users = await lookup('mention', 'ab'); mention = users.items[0]?.content; report.mention = { requestSucceeded: true, resultCount: users.items.length }; }
    catch { report.mention = { requestSucceeded: false }; }
    for (const kind of ['photo', 'collage', 'video']) {
      let id;
      if (kind === 'collage') id = await store.persistCollage(original.composition.background.cells.map(cell => cell.photo));
      else if (kind === 'photo') id = await store.persistCapture(photo);
      else { const v = await store.readCapture('mw3eoha3-h0ivf8cz'); id = await store.persistCapture(v.composition.background.asset); }
      owned.push(id); report.sessions[kind] = id;
      let h = history.createEditorHistory((await store.readCapture(id)).composition);
      const text = { ...tools.newText(), text: 'Küçük anlar,\ngüzel hikâyeler.', fontId: 'serif', fontSize: .075, transform: { x: .5, y: .3, scale: 1, rotation: -.06 } };
      const sticker = { ...tools.newSticker({ kind: 'emoji', value: '✨' }), transform: { x: .78, y: .46, scale: .7, rotation: .2 } };
      const place = { ...tools.newSticker(location.items[0].content), transform: { x: .5, y: .66, scale: .8, rotation: 0 } };
      const link = { ...tools.newSticker({ kind: 'link', url: 'https://duyona.com/', label: 'Duyona' }), transform: { x: .5, y: .76, scale: .65, rotation: 0 } };
      const ink = { id: 'qa-ink', kind: 'stroke', tool: 'brush', color: '#B55239', width: .018, points: [{ x: .22,y:.41 }, {x:.45,y:.43}, {x:.76,y:.40}] };
      const eraser = { ...ink, id: 'qa-eraser', tool: 'eraser', width: .06, points: [{x:.48,y:.39}, {x:.48,y:.45}] };
      for (const layer of [text, sticker, place, link, ink, eraser]) h = history.editHistory(h, { type: 'put-layer', layer });
      if (mention) h = history.editHistory(h, { type: 'put-layer', layer: { ...tools.newSticker(mention), transform: {x:.5,y:.87,scale:.65,rotation:0} } });
      if (kind === 'video') h = history.editHistory(h, { type: 'mute' });
      const expected = JSON.stringify(h.present.layers);
      h = history.editHistory(h, { type: 'delete-layer', id: text.id }); h = history.editHistory(h, { type: 'undo' });
      assert(JSON.stringify(h.present.layers) === expected, 'Undo deletion failed');
      h = history.editHistory(h, { type: 'redo' }); h = history.editHistory(h, { type: 'undo' });
      await store.saveCaptureComposition(id, h.present);
      assert(JSON.stringify((await store.readCapture(id)).composition.layers) === expected, 'Native layer roundtrip failed');
      report.checks.push(kind + ': text, emoji, location, link, ink, eraser, deletion undo/redo and durable local recovery');
    }
    if (!search.gifConfigured()) {
      try { await search.searchStickers('gif', 'hello', new AbortController().signal); throw new Error('Missing key did not fail'); }
      catch (error) { assert(error.message.includes('yapılandırılmadı'), 'Wrong missing key state'); }
      report.checks.push('missing GIF credential produces explicit unavailable state');
    }
    assert(JSON.stringify((await store.readCapture(original.id)).composition) === JSON.stringify(original.composition), 'Source QA session changed');
    report.checks.push('original QA media/session preserved');
    return report;
  } finally { if (owned.includes(JSON.parse(await fs.readAsStringAsync(pointer)).id)) await fs.writeAsStringAsync(pointer, previous); }
}
runDeviceProbe(probe, {}, 'iPhone').then(report => { console.log(JSON.stringify(report, null, 2)); if (!report.passed) process.exitCode = 1; }).catch(error => { console.error(error.message); process.exitCode = 1; });
