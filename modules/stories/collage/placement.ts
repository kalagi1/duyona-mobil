import type { PhotoAsset } from '../core/media';
import type { Transform } from '../editor/model';
export function constrainPlacement(photo: Pick<PhotoAsset, 'width' | 'height'>, width: number, height: number, transform: Transform): Transform {
  const scale = Math.max(1, Math.min(4, transform.scale));
  const cover = Math.max(width / photo.width, height / photo.height);
  const dx = (photo.width * cover * scale - width) / (2 * width);
  const dy = (photo.height * cover * scale - height) / (2 * height);
  return { x: Math.max(.5 - dx, Math.min(.5 + dx, transform.x)), y: Math.max(.5 - dy, Math.min(.5 + dy, transform.y)), scale, rotation: 0 };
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
