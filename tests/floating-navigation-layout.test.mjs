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
    assert.equal(result.buttonBottom - result.barBottom - Math.max(44, scale(40)) - 2*scale(8), 12);
    assert.ok(result.barBottom >= bottomInset);
  }
});

test('larger create and smaller heart share a right-side center with space between them',()=>{
 for(const width of [320,390,430])for(const bottomInset of [0,34,48]){
  const geometry=floatingNavigationLayout({width,bottomInset,platform:'ios',hasBottomBar:true});
  assert.ok(geometry.buttonSize>geometry.heartSize);
  assert.equal(geometry.buttonRight+geometry.buttonSize/2,geometry.heartRight+geometry.heartSize/2);
  assert.equal(geometry.heartBottom-geometry.buttonBottom-geometry.buttonSize,12);
 }
});
