export function initialFeedHeaderScroll() {
  return { offset: 0, direction: 0, travel: 0, hidden: false };
}

export function nextFeedHeaderScroll(previous, offset, maxOffset) {
  const y = Math.max(0, Math.min(offset, Math.max(0, maxOffset)));
  if (y <= 0) return initialFeedHeaderScroll();
  // Ignore rubber-band motion at the bottom of iOS lists.
  if (offset > maxOffset) return { ...previous, offset: y, travel: 0 };
  const delta = y - previous.offset;
  if (!delta) return previous;
  const direction = Math.sign(delta);
  const travel = (direction === previous.direction ? previous.travel : 0) + Math.abs(delta);
  const hidden = direction > 0 && travel >= 16 && y >= 24
    ? true
    : direction < 0 && travel >= 5 ? false : previous.hidden;
  return { offset: y, direction, travel, hidden };
}
