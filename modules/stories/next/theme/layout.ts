/** Pure geometry shared by the shell and layout tests; no legacy helpers. */
export function composerLayout(width: number, height: number, insets: { top: number; bottom: number; left: number; right: number }) {
  const availableWidth = Math.max(0, width - insets.left - insets.right);
  // The media occupies the screen width; controls overlay it inside safe areas.
  const stageHeight = Math.min(height, availableWidth * 16 / 9);
  const stageWidth = stageHeight * 9 / 16;
  return { stageWidth, stageHeight, top: (height - stageHeight) / 2 };
}
