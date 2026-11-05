import test from 'node:test';
import assert from 'node:assert/strict';
import { storyFrameLayout, STORY_EXPORT_SIZE, STORY_ASPECT_RATIO } from '../app/src/lib/storyLayout.js';

test('camera, editor and viewer composition keeps the export ratio on different screens', () => {
  for (const [width, height, top, bottom] of [[375,667,20,0],[393,852,59,34],[430,932,59,34],[360,800,24,24],[1024,768,24,20]]) {
    const frame = storyFrameLayout(width,height,{top,bottom});
    assert.ok(Math.abs(frame.width / frame.height - STORY_ASPECT_RATIO) < 1e-10);
    assert.ok(frame.left >= 0);
    assert.ok(frame.top >= top);
    assert.ok(frame.top + frame.height <= height - bottom - 96);
    assert.ok(Math.abs(frame.left * 2 + frame.width - width) < 1e-10);
    // Every canvas point is preserved by uniform export and display scaling.
    const exportScale = STORY_EXPORT_SIZE.width / frame.width;
    assert.ok(Math.abs(frame.height * exportScale - STORY_EXPORT_SIZE.height) < 1e-8);
  }
});

test('missing safe-area values still reserve room for story actions', () => {
  const frame = storyFrameLayout(390,844);
  assert.equal(frame.width / frame.height, STORY_EXPORT_SIZE.width / STORY_EXPORT_SIZE.height);
  assert.ok(frame.top + frame.height <= 844 - 104);
});

test('camera controls fit directly below the 9:16 frame without duplicated safe area', async () => {
  const { storyCameraLayout } = await import('../app/src/lib/storyLayout.js');
  for (const [width, height, top, bottom] of [[320,568,20,0],[375,667,20,0],[393,852,59,34],[430,932,59,34],[360,800,24,24],[412,915,24,24],[844,390,0,21]]) {
    const { frame, controls } = storyCameraLayout(width, height, { top, bottom });
    assert.ok(Math.abs(frame.width / frame.height - 9 / 16) < 1e-10);
    assert.ok(frame.top >= top);
    assert.equal(controls.top, frame.top + frame.height);
    assert.ok(Math.abs(controls.top + controls.height + Math.max(8, bottom) - height) < 1e-8);
    assert.ok(frame.width <= width);
    assert.ok(controls.height >= 60 + 12);
    // The shutter and two flexible side controls remain within a 320px screen.
    assert.ok((controls.width - 24 - 20 - 60) / 2 >= 90);
    assert.ok(frame.width >= storyFrameLayout(width, height, { top, bottom }).width);
  }
});
