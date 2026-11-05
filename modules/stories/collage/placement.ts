import type { PhotoAsset } from '../core/media';
import type { Transform } from '../editor/model';
export function constrainPlacement(photo: Pick<PhotoAsset, 'width' | 'height'>, width: number, height: number, transform: Transform): Transform {
  const rotation = Math.atan2(Math.sin(transform.rotation), Math.cos(transform.rotation));
  const c = Math.cos(rotation), s = Math.sin(rotation);
  const cover = Math.max(width / photo.width, height / photo.height);
  // Project the cell into image coordinates, then clamp the image center there.
  // This keeps every cell corner covered even while rotating the source.
  const requiredW = Math.abs(c) * width + Math.abs(s) * height;
  const requiredH = Math.abs(s) * width + Math.abs(c) * height;
  const minimum = Math.max(1, requiredW / (photo.width * cover), requiredH / (photo.height * cover));
  const scale = Math.max(minimum, Math.min(4, transform.scale));
  const limitU = Math.max(0, (photo.width * cover * scale - requiredW) / 2);
  const limitV = Math.max(0, (photo.height * cover * scale - requiredH) / 2);
  const dx = (transform.x - .5) * width, dy = (transform.y - .5) * height;
  const u = Math.max(-limitU, Math.min(limitU, c * dx + s * dy));
  const v = Math.max(-limitV, Math.min(limitV, -s * dx + c * dy));
  return { x: .5 + (c * u - s * v) / width, y: .5 + (s * u + c * v) / height, scale, rotation };
}
export function cellImageRect(photo: Pick<PhotoAsset, 'width' | 'height'>, width: number, height: number, transform: Transform) {
  const value = constrainPlacement(photo, width, height, transform);
  const cover = Math.max(width / photo.width, height / photo.height) * value.scale;
  const imageWidth = photo.width * cover, imageHeight = photo.height * cover;
  return { width: imageWidth, height: imageHeight, left: value.x * width - imageWidth / 2, top: value.y * height - imageHeight / 2 };
}
export function gesturePlacement(start: Transform, width: number, height: number, deltaX: number, deltaY: number, ratio: number, anchorX: number, anchorY: number): Transform {
  const scale = Math.max(1, Math.min(4, start.scale * ratio));
  const appliedRatio = scale / start.scale;
  return { ...start, scale, x: (start.x * width * appliedRatio + anchorX * (1 - appliedRatio) + deltaX) / width, y: (start.y * height * appliedRatio + anchorY * (1 - appliedRatio) + deltaY) / height };
}
