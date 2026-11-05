import test from 'node:test';
import assert from 'node:assert/strict';
import { initialFeedHeaderScroll, nextFeedHeaderScroll } from '../app/src/lib/feedHeaderScroll.js';

test('scrolling down hides the header and the first upward gesture restores it mid-feed', () => {
  let state = initialFeedHeaderScroll();
  for (const y of [8,16,24,100,400]) state = nextFeedHeaderScroll(state,y,1000);
  assert.equal(state.hidden,true);
  state = nextFeedHeaderScroll(state,394,1000);
  assert.equal(state.hidden,false);
});
test('small scroll events accumulate, jitter does not toggle the header', () => {
  let state = nextFeedHeaderScroll(initialFeedHeaderScroll(),60,1000);
  state = nextFeedHeaderScroll(state,59,1000);
  assert.equal(state.hidden,true);
  for (const y of [58,57,56,55]) state = nextFeedHeaderScroll(state,y,1000);
  assert.equal(state.hidden,false);
});
test('top refresh and short feeds always show the header; bottom bounce does not reveal it', () => {
  let state = nextFeedHeaderScroll(initialFeedHeaderScroll(),1000,1000);
  for (const y of [1010,1030,1020,1000]) state = nextFeedHeaderScroll(state,y,1000);
  assert.equal(state.hidden,true);
  assert.equal(nextFeedHeaderScroll(state,-20,1000).hidden,false);
  assert.equal(nextFeedHeaderScroll(state,12,-30).hidden,false);
});
