import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverLayout } from '../app/src/lib/discoverLayout.js';
import { floatingNavigationLayout } from '../app/src/lib/floatingNavigationLayout.js';

// Kesfet, alt menunun ustunde kalan yere kaydirmadan sigmali.
const roomFor = ({ width, height, top, bottom, platform }) => height - top - (height < 720 ? 73 : 89)
  - floatingNavigationLayout({ width, bottomInset: bottom, platform, hasBottomBar: true }).buttonBottom;

test('discover fits above the floating bar on common phones', () => {
  for (const phone of [
    { width: 384, height: 832, top: 36, bottom: 14, platform: 'android' },
    { width: 360, height: 740, top: 24, bottom: 48, platform: 'android' },
    { width: 412, height: 915, top: 40, bottom: 24, platform: 'android' },
    { width: 375, height: 667, top: 20, bottom: 0, platform: 'ios' },
    { width: 390, height: 844, top: 47, bottom: 34, platform: 'ios' },
    { width: 430, height: 932, top: 59, bottom: 34, platform: 'ios' },
  ]) {
    const room = roomFor(phone);
    const layout = discoverLayout({ room });
    assert.equal(layout.fits, true, `${phone.width}x${phone.height}`);
    assert.ok(layout.total <= room);
  }
});

test('sizes only shrink as far as the screen needs and never past the tight layout', () => {
  const roomy = discoverLayout({ room: 2000 });
  assert.equal(roomy.card.icon, 44);
  assert.equal(roomy.story.title, 22);
  const tight = discoverLayout({ room: 100 });
  assert.equal(tight.fits, false);
  assert.equal(tight.card.icon, 36);
  let previous = 0;
  for (let room = tight.total + 6; room <= roomy.total + 6; room += 10) {
    const { total } = discoverLayout({ room });
    assert.ok(total >= previous && total <= room);
    previous = total;
  }
});

test('enlarged system text is counted, so the page scrolls instead of clipping', () => {
  const room = 613;
  assert.ok(discoverLayout({ room, fontScale: 1.15 }).total <= room);
  const large = discoverLayout({ room: 480, fontScale: 1.6 });
  assert.equal(large.fits, false);
  assert.ok(large.total > 480);
});
