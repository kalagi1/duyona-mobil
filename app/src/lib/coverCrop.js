export const clampCoverOffset = (imageWidth, imageHeight, frameWidth, frameHeight, zoom, x, y) => {
  const scale = Math.max(frameWidth / imageWidth, frameHeight / imageHeight) * zoom;
  const limitX = Math.max(0, (imageWidth * scale - frameWidth) / 2);
  const limitY = Math.max(0, (imageHeight * scale - frameHeight) / 2);
  return { scale, x: Math.max(-limitX, Math.min(limitX, x)), y: Math.max(-limitY, Math.min(limitY, y)) };
};
export const getCoverCrop = (imageWidth, imageHeight, frameWidth, frameHeight, zoom, x, y) => {
  const position = clampCoverOffset(imageWidth, imageHeight, frameWidth, frameHeight, zoom, x, y);
  const width = Math.min(imageWidth, Math.round(frameWidth / position.scale));
  const height = Math.min(imageHeight, Math.round(frameHeight / position.scale));
  return {
    originX: Math.max(0, Math.min(imageWidth - width, Math.round((imageWidth - frameWidth / position.scale) / 2 - position.x / position.scale))),
    originY: Math.max(0, Math.min(imageHeight - height, Math.round((imageHeight - frameHeight / position.scale) / 2 - position.y / position.scale))),
    width, height,
  };
};
