import type { LayerAnimation } from '../editor/animation';
import { captionLayer } from '../captions/model';
import { filterParameters } from '../filters/model';
import { storyDurationMs } from '../audio/model';
import { needsVideoExport, validateComposition, type Composition } from '../core/composition';
import { constrainMedia } from '../editor/geometry';
import type { Layer, Transform } from '../editor/model';
export const MAX_EXPORT_BYTES = 30 * 1024 * 1024;
export type SnapshotPart = Readonly<{ background: boolean; drawing: boolean; layers: readonly Exclude<Layer, { kind: 'stroke' }>[] }>;
export type ExportPart = { kind: 'snapshot'; snapshot: SnapshotPart; startMs?:number;endMs?:number; animation?: LayerAnimation } | { kind: 'gif'; uri: string; width: number; height: number; transform: Transform; animation?: LayerAnimation };
export function exportPlan(composition: Composition) {
  validateComposition(composition);
  const video = composition.background.kind === 'single' && composition.background.asset.kind === 'video' ? composition.background : null;
  const parts: ExportPart[] = [];
  let snapshot: SnapshotPart = { background: !video, drawing: true, layers: [] };
  let gifCount = 0, durationMs = 3000;
  for (const layer of composition.layers) {
    if (layer.kind === 'stroke') continue;
    if (layer.kind === 'sticker' && layer.content.kind === 'gif') {
      gifCount++; durationMs = Math.max(durationMs, layer.content.durationMs);
      if (snapshot.background || snapshot.drawing || snapshot.layers.length) parts.push({ kind: 'snapshot', snapshot });
      parts.push({ kind: 'gif', uri: layer.content.localUri, width: layer.width, height: layer.height, transform: layer.transform, ...(layer.animation ? { animation: layer.animation } : {}) });
      snapshot = { background: false, drawing: false, layers: [] };
    } else if (layer.animation) {
      if (snapshot.background || snapshot.drawing || snapshot.layers.length) parts.push({ kind: 'snapshot', snapshot });
      parts.push({ kind: 'snapshot', snapshot: { background: false, drawing: false, layers: [layer] }, animation: layer.animation });
      snapshot = { background: false, drawing: false, layers: [] };
    } else snapshot = { ...snapshot, layers: [...snapshot.layers, layer] };
  }
  if (gifCount > 6) throw new Error('Bellek sınırı nedeniyle bir Story’de en fazla 6 hareketli GIF dışa aktarılabilir.');
  if (snapshot.background || snapshot.drawing || snapshot.layers.length) parts.push({ kind: 'snapshot', snapshot });
  if(composition.captions?.burnIn)for(const cue of composition.captions.cues)parts.push({kind:'snapshot',snapshot:{background:false,drawing:false,layers:[captionLayer(composition.captions,cue)]},startMs:cue.startMs,endMs:cue.endMs});
  return { mime: needsVideoExport(composition) ? 'video/mp4' as const : 'image/jpeg' as const, parts,
    filter: video ? filterParameters(video.asset.filter) : null,
    sourceUri: video?.asset.uri ?? null, sourceWidth: video?.asset.width ?? null, sourceHeight: video?.asset.height ?? null,
    transform: video ? constrainMedia(video.transform) : null, muted: video?.muted ?? true,
    ...(video?.asset.kind === 'video' && video.asset.coverTimeMs !== undefined ? { coverTimeMs: video.asset.coverTimeMs } : {}),
    music: composition.music ?? null, originalVolume: composition.originalVolume ?? 1,
    durationMs: composition.music ? storyDurationMs(composition) : video?.asset.kind === 'video' ? video.asset.durationMs : durationMs, maxBytes: MAX_EXPORT_BYTES };
}
export function checkAbort(signal: AbortSignal) { if (signal.aborted) throw new Error('EXPORT_CANCELLED'); }
