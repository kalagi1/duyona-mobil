import test from 'node:test';
import assert from 'node:assert/strict';
import { clampZoom, containedMediaSize, MAX_MEDIA_ZOOM, zoomOffset } from '../app/src/lib/mediaZoom.js';

test('portrait and landscape media fit without stretching', () => {
  assert.deepEqual(containedMediaSize(400, 800, 1080, 1920), { width: 400, height: 400 * 1920 / 1080 });
  assert.deepEqual(containedMediaSize(400, 800, 1920, 1080), { width: 400, height: 225 });
  assert.deepEqual(containedMediaSize(400, 800, 0, 0), { width: 400, height: 800 });
});
test('zoom is limited to original size through six times', () => {
  assert.equal(clampZoom(0.2, 1, MAX_MEDIA_ZOOM), 1);
  assert.equal(clampZoom(12, 1, MAX_MEDIA_ZOOM), 6);
  assert.equal(clampZoom(2.7, 1, MAX_MEDIA_ZOOM), 2.7);
});
test('letterboxed media cannot be dragged into empty space', () => {
  assert.equal(zoomOffset(900, 3, 400, 400), 400);
  assert.equal(zoomOffset(-900, 3, 400, 400), -400);
  assert.equal(zoomOffset(90, 3, 800, 225), 0);
  assert.equal(zoomOffset(900, 6, 800, 225), 275);
  assert.equal(zoomOffset(900, 1, 400, 400), 0);
});
