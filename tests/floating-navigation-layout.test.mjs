import test from 'node:test';
import assert from 'node:assert/strict';
import { floatingNavigationLayout } from '../app/src/lib/floatingNavigationLayout.js';

test('standalone pages do not reserve a nonexistent tab bar', () => {
  for (const bottomInset of [0, 24, 34]) {
    const result = floatingNavigationLayout({width:390,bottomInset,platform:'ios'});
    assert.equal(result.buttonBottom, Math.max(bottomInset,16));
  }
});
test('create button clears the real bar on iOS and Android across screen widths', () => {
  for (const platform of ['ios','android']) for (const width of [320,375,430]) for (const bottomInset of [0,34,48]) {
    const scale = x => Math.round(x * Math.min(width / 375,1.05));
    const result = floatingNavigationLayout({width,bottomInset,platform,hasBottomBar:true});
    assert.equal(result.buttonBottom - result.barBottom - scale(40) - 2*scale(8), 12);
    if (platform === 'android') assert.ok(result.barBottom >= bottomInset);
  }
});
