// Android: video kodlayici olmadigi icin yalnizca duragan Story'ler (fotograf, renk,
// yazi, sticker, cizim) tek bir JPEG sahne goruntusu olarak disa aktarilir.
import * as FileSystem from 'expo-file-system/legacy';
import { releaseCapture } from 'react-native-view-shot';
import { STORY_CANVAS } from '../config';
import { stillBlocker, type Composition } from '../core/composition';
import { validateExport } from './contracts';
import type { StoryExport } from './exporter';
import { checkAbort, exportPlan, type SnapshotPart } from './plan';

export async function renderStill(composition: Composition, capture: (part: SnapshotPart) => Promise<string>, signal: AbortSignal, progress: (fraction: number) => void): Promise<StoryExport> {
  checkAbort(signal);
  const blocker = stillBlocker(composition);
  if (blocker) throw new Error(blocker);
  const { parts, maxBytes } = exportPlan(composition);
  if (parts.length !== 1 || parts[0].kind !== 'snapshot') throw new Error('Bu hikâye Android’de henüz paylaşılamıyor.');
  if (!FileSystem.documentDirectory) throw new Error('Cihaz depolaması kullanılamıyor.');
  const captured = await capture(parts[0].snapshot);
  try {
    checkAbort(signal);
    progress(.7);
    const directory = `${FileSystem.documentDirectory}duyona-stories-v1/exports/`;
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    // Dosya adi publish/storage.ts localExportUri kuralina uymali (hex ve tire).
    const uri = `${directory}${Date.now().toString(16)}-${Math.floor(Math.random() * 1e9).toString(16)}.jpg`;
    await FileSystem.copyAsync({ from: captured.startsWith('/') ? `file://${captured}` : captured, to: uri });
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || !info.size) throw new Error('Hikâye görüntüsü kaydedilemedi.');
    if (info.size > maxBytes) throw new Error('Çıktı 30 MB sınırını aşıyor.');
    const output: StoryExport = { compositionId: composition.id, revision: composition.revision, uri, mime: 'image/jpeg', width: STORY_CANVAS.width, height: STORY_CANVAS.height, bytes: info.size, durationMs: null };
    validateExport(composition, output);
    checkAbort(signal);
    progress(1);
    return output;
  } finally { releaseCapture(captured); }
}
