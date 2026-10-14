const clampPositive = (value, fallback) => {
  const next = Number(value);
  return Number.isFinite(next) && next > 0 ? next : fallback;
};

export function getStoryMediaFrame({
  mediaWidth,
  mediaHeight,
  containerWidth,
  containerHeight,
  resizeMode = "contain",
}) {
  const safeContainerWidth = clampPositive(containerWidth, 1);
  const safeContainerHeight = clampPositive(containerHeight, 1);
  const safeMediaWidth = clampPositive(mediaWidth, safeContainerWidth);
  const safeMediaHeight = clampPositive(mediaHeight, safeContainerHeight);

  const scale =
    String(resizeMode).toLowerCase() === "cover"
      ? Math.max(
          safeContainerWidth / safeMediaWidth,
          safeContainerHeight / safeMediaHeight
        )
      : Math.min(
          safeContainerWidth / safeMediaWidth,
          safeContainerHeight / safeMediaHeight
        );

  const width = safeMediaWidth * scale;
  const height = safeMediaHeight * scale;

  return {
    x: (safeContainerWidth - width) / 2,
    y: (safeContainerHeight - height) / 2,
    width,
    height,
    offsetX: (safeContainerWidth - width) / 2,
    offsetY: (safeContainerHeight - height) / 2,
  };
}

export default getStoryMediaFrame;
