import * as FileSystem from 'expo-file-system/legacy';
import type { PhotoAsset } from '../core/media';
import { exportNative } from '../export/native';

function collection(ownerId: number) {
  if (!FileSystem.documentDirectory || !Number.isSafeInteger(ownerId) || ownerId < 1) throw new Error('Çıkartma koleksiyonu açılamadı.');
  return `${FileSystem.documentDirectory}duyona-stories-v1/stickers/${ownerId}/`;
}

export function canCreatePersonalSticker() {
  try {
    const native = exportNative();
    return native.personalStickerAvailable === true && typeof native.createPersonalStickerAsync === 'function';
  } catch { return false; }
}

export async function personalStickers(ownerId: number): Promise<PhotoAsset[]> {
  const dir = collection(ownerId);
  if (!(await FileSystem.getInfoAsync(dir)).exists) return [];
  return (await FileSystem.readDirectoryAsync(dir)).sort().reverse().flatMap(name => {
    const match = /^([a-z0-9-]+)_(\d+)x(\d+)\.png$/.exec(name);
    if (!match) return [];
    return [{ kind: 'photo', id: match[1], uri: dir + name, width: Number(match[2]), height: Number(match[3]) }];
  });
}

export async function savePersonalSticker(ownerId: number, source: string): Promise<PhotoAsset> {
  const dir = collection(ownerId), native = exportNative();
  if (native.personalStickerAvailable !== true || !native.createPersonalStickerAsync) throw new Error('Bu cihazda arka plan kaldırılamıyor.');
  const result = await native.createPersonalStickerAsync(source);
  try {
    if (![result.width, result.height].every(value => Number.isSafeInteger(value) && value > 0 && value <= 2048)) throw new Error('Çıkartma boyutu geçersiz.');
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const uri = `${dir}${id}_${result.width}x${result.height}.png`;
    const pending = `${uri}.pending`;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    try {
      await FileSystem.copyAsync({ from: result.uri, to: pending });
      await FileSystem.moveAsync({ from: pending, to: uri });
    } finally {
      await FileSystem.deleteAsync(pending, { idempotent: true }).catch(() => {});
    }
    return { kind: 'photo', id, uri, width: result.width, height: result.height };
  } finally {
    await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => {});
  }
}
