const { spawnSync } = require('node:child_process');

// Both installed builds can claim the Expo URL scheme. Launch the current
// bundle explicitly instead of resolving a shared deep link to the old build.
const currentBundle = require('../app.json').expo.ios.bundleIdentifier;
const check = spawnSync('xcrun', ['simctl', 'get_app_container', 'booted', currentBundle, 'app'], { encoding: 'utf8' });
if (check.status !== 0) {
  console.error('Boot an iOS simulator and install the current Duyona build first (npm run ios).');
  process.exit(1);
}
const result = spawnSync('xcrun', ['simctl', 'launch', 'booted', currentBundle], { stdio: 'inherit' });
process.exit(result.status ?? 1);
