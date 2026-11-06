import { Album, Asset, AssetField, MediaType, Query } from 'expo-media-library';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { MediaAsset } from '../core/media';
import { inspectVideo } from '../storage/captures';
import type { LibraryAlbum, LibraryItem, LibraryPage } from './model';

const PAGE_SIZE = 60;
export async function loadLibraryPage(albumId: string | null, offset: number): Promise<LibraryPage> {
  const query = new Query().within(AssetField.MEDIA_TYPE, [MediaType.IMAGE, MediaType.VIDEO])
    .orderBy({ key: AssetField.CREATION_TIME, ascending: false }).offset(offset).limit(PAGE_SIZE);
  if (albumId) query.album(new Album(albumId));
  // Lightweight metadata only: no original-file/iCloud download while scrolling.
  // SDK 57 IDs already are ph:// (iOS) or content:// (Android) thumbnail sources.
  const rows = await query.exeForMetadata();
  return {
    items: rows.map(row => ({ id: row.id, kind: row.mediaType === MediaType.VIDEO ? 'video' : 'photo', thumbnailUri: row.id, durationMs: row.duration ?? 0 })),
    nextOffset: rows.length === PAGE_SIZE ? offset + rows.length : null,
  };
}
export async function loadLibraryAlbums(): Promise<LibraryAlbum[]> {
  const albums = await Album.getAll();
  const result: LibraryAlbum[] = [];
  for (let i = 0; i < albums.length; i += 20) {
    result.push(...await Promise.all(albums.slice(i, i + 20).map(async album => ({ id: album.id, title: await album.getTitle() }))));
  }
  return result.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
}
export async function resolveLibraryItem(item: LibraryItem, signal: AbortSignal): Promise<MediaAsset> {
  if (signal.aborted) throw new Error('İptal edildi.');
  const native = new Asset(item.id);
  // getUri resolves iCloud originals and supported slow-motion compositions.
  const uri = await native.getUri();
  if (signal.aborted) throw new Error('İptal edildi.');
  if (item.kind === 'video') {
    const video = await inspectVideo(uri);
    if (signal.aborted) throw new Error('İptal edildi.');
    return { id: item.id, ...video };
  }
  const context = ImageManipulator.manipulate(uri);
  try {
    const image = await context.renderAsync();
    try {
      if (signal.aborted) throw new Error('İptal edildi.');
      // Normalize HEIC/EXIF orientation into an actual JPEG, never rename an original.
      const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
      if (signal.aborted) throw new Error('İptal edildi.');
      return { id: item.id, kind: 'photo', uri: result.uri, width: result.width, height: result.height };
    } finally { image.release(); }
  } finally { context.release(); }
}
