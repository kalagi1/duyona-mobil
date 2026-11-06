// Physical iPhone rendering probe. Opens only the signed-in owner's real Stories.
// Does not send likes, DMs or publications. Screenshots capture the actual UI;
// the later frame is observational because the user can also navigate on-device.
const { runDeviceProbe } = require('./stories-inspector-client.cjs');
async function probe(mod) {
  const fs = mod('node_modules/expo-file-system/src/legacy/index.ts');
  if (!fs.documentDirectory.includes('/var/mobile/')) throw Error('Physical iPhone required.');
  const api = mod('app/src/lib/apiClient.js').default;
  const owner = (await api.get('/profile')).data;
  const response = await api.get('/stories');
  const own = response.data.find(group => group.user.id === owner.id);
  if (!own?.items.length) throw Error('The signed-in owner needs an active real Story.');
  const router = mod('node_modules/expo-router/build/imperative-api.js').router;
  const shot = mod('node_modules/react-native-view-shot/src/index.tsx');
  const root = fs.documentDirectory + 'story-viewer-qa/';
  await fs.makeDirectoryAsync(root, { intermediates: true });
  const capture = async name => {
    const uri = await shot.captureScreen({ format: 'png', result: 'tmpfile' });
    const from = uri.startsWith('file:') ? uri : 'file://' + uri;
    await fs.copyAsync({ from, to: root + name });
    shot.releaseCapture(uri);
    const info = await fs.getInfoAsync(root + name);
    if (!info.exists || !info.size) throw Error('Empty screenshot.');
    return { name, bytes: info.size };
  };
  router.push({ pathname: '/story/viewer', params: { userId: String(owner.id), storyId: String(own.items[0].id), scope: 'profile' } });
  await new Promise(resolve => setTimeout(resolve, 1800));
  const first = await capture('viewer-first.png');
  await new Promise(resolve => setTimeout(resolve, 5400));
  const next = await capture('viewer-later.png');
  const report = { physical: true, ownerId: owner.id, liveStoryIds: own.items.map(item => item.id), liveTypes: own.items.map(item => item.media_type), screenshots: [first, next], usesLiveBackend: true, sentMessages: false, sentLikes: false, publishedMedia: false, physicalGesturesTested: false };
  await fs.writeAsStringAsync(root + 'report.json', JSON.stringify(report, null, 2));
  return report;
}
runDeviceProbe(probe, {}, 'iPhone').then(report => { console.log(JSON.stringify(report, null, 2)); if (!report.passed) process.exitCode = 1; }).catch(error => { console.error(error.message); process.exitCode = 1; });
