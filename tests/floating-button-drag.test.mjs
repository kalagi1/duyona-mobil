import test from 'node:test';
import assert from 'node:assert/strict';
import { floatingButtonBounds, clampButtonOffset, rememberButtonOffset, restoreButtonOffset } from '../app/src/lib/floatingButtonDrag.js';

test('initial position remains the existing right/bottom anchor', () => {
  for (const width of [320, 390, 768]) {
    const bounds = floatingButtonBounds({ width, height: 844, bottom: 100, top: 54 });
    assert.deepEqual(restoreButtonOffset(null, bounds), { x: 0, y: 0 });
    assert.equal(bounds.originX, width - 16 - 58);
    assert.equal(bounds.originY, 844 - 100 - 58);
  }
});
test('dragging cannot escape safe edges or cover the bottom navigation', () => {
  const bounds = floatingButtonBounds({ width: 390, height: 844, bottom: 100, top: 54, left: 0, right: 0 });
  for (const offset of [{ x: -9999, y: -9999 }, { x: 9999, y: 9999 }]) {
    const point = clampButtonOffset(offset, bounds);
    assert.ok(point.x + bounds.originX >= bounds.minX);
    assert.ok(point.x + bounds.originX <= bounds.maxX);
    assert.ok(point.y + bounds.originY >= bounds.minY);
    assert.ok(point.y + bounds.originY <= bounds.maxY);
  }
});
test('placement survives resizing and collapsed bounds stay finite', () => {
  const oldBounds = floatingButtonBounds({ width: 390, height: 844, bottom: 100, top: 54 });
  const placement = rememberButtonOffset({ x: -140, y: -280 }, oldBounds);
  for (const size of [{ width: 844, height: 390 }, { width: 80, height: 100 }]) {
    const bounds = floatingButtonBounds({ ...size, bottom: 100, top: 54 });
    const restored = restoreButtonOffset(placement, bounds);
    assert.ok(Number.isFinite(restored.x) && Number.isFinite(restored.y));
    assert.deepEqual(clampButtonOffset(restored, bounds), restored);
  }
});
