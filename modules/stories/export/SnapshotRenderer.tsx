import ColorBackdrop from '../create/ColorBackdrop';
import FilteredPhoto from '../filters/FilteredPhoto';
import type { FilterSettings } from '../filters/model';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { PixelRatio, Platform, StyleSheet, View } from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import type { Composition } from '../core/composition';
import { constrainMedia, mediaRect } from '../editor/geometry';
import { constrainPlacement } from '../collage/placement';
import { Drawing } from '../editor/DrawingPlane';
import { ObjectContent } from '../editor/SceneObject';
import ObjectFrame from '../editor/ObjectFrame';
import type { Layer } from '../editor/model';
import { checkAbort, type SnapshotPart } from './plan';
export type SnapshotControl = { capture: (composition: Composition, part: SnapshotPart, signal: AbortSignal) => Promise<string> };
type Request = { id: number; composition: Composition; part: SnapshotPart; resolve: (uri: string) => void; reject: (error: Error) => void };
function SnapshotPhoto({ asset, width, height, transform, onLoad, onError }: { asset: { uri: string; width: number; height: number; filter?: FilterSettings }; width: number; height: number; transform: ReturnType<typeof constrainMedia>; onLoad: (uri: string) => void; onError: () => void }) {
  const rect = mediaRect(asset, width, height, transform);
  return <View style={{ position: 'absolute', ...rect, transform: [{ rotate: `${transform.rotation}rad` }] }}><FilteredPhoto uri={asset.uri} filter={asset.filter} style={StyleSheet.absoluteFill} contentFit="fill" transition={0} onLoad={() => onLoad(asset.uri)} onError={onError} /></View>;
}
export function Surface({ request, width, height, preview = false, videoFrame }: { request: Request; width: number; height: number; preview?: boolean; videoFrame?: React.ReactNode }) {
  const root = useRef<View>(null), captured = useRef(false), images = useRef(new Set<string>()), laidOut = useRef(false);
  const bg = request.composition.background;
  const photos = !request.part.background ? [] : bg.kind === 'collage' ? bg.cells.map(c => c.photo) : bg.kind === 'single' && bg.asset.kind === 'photo' ? [bg.asset] : [];
  const required = new Set([...photos.map(p => p.uri), ...request.part.layers.filter(l => l.kind === 'sticker' && l.content.kind === 'photo').map(l => `layer:${l.id}`)]);
  async function ready() {
    if (preview) return;
    if (captured.current || !laidOut.current || [...required].some(uri => !images.current.has(uri))) return;
    captured.current = true;
    try {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (!root.current) throw new Error('Sahne görüntüsü alınamadı.');
      request.resolve(await captureRef(root, { ...(Platform.OS === 'android' && request.part.background ? { format: 'jpg' as const, quality: 0.92 } : { format: 'png' as const }), result: 'tmpfile', width: 1080 / (Platform.OS === 'ios' ? PixelRatio.get() : 1), height: 1920 / (Platform.OS === 'ios' ? PixelRatio.get() : 1), useRenderInContext: false }));
    } catch (error) { request.reject(error instanceof Error ? error : new Error('Sahne görüntüsü alınamadı.')); }
  }
  const failed = () => request.reject(new Error('Kaynak görsel yüklenemedi; eksik görselle export yapılmadı.'));
  const loaded = (uri: string) => { images.current.add(uri); void ready(); };
  return <View ref={root} collapsable={false} onLayout={() => { laidOut.current = true; void ready(); }} style={{ width, height, overflow: 'hidden', backgroundColor: request.part.background ? '#121212' : 'transparent' }}>
    {videoFrame}
    {request.part.background && (bg.kind === 'color' ? <ColorBackdrop {...bg} /> : bg.kind === 'single' ? <SnapshotPhoto asset={bg.asset} width={width} height={height} transform={constrainMedia(bg.transform)} onLoad={loaded} onError={failed} /> : bg.cells.map(cell => <View key={cell.id} style={{ position: 'absolute', left: cell.frame.x * width, top: cell.frame.y * height, width: cell.frame.width * width, height: cell.frame.height * height, overflow: 'hidden' }}><SnapshotPhoto asset={cell.photo} width={cell.frame.width * width} height={cell.frame.height * height} transform={constrainPlacement(cell.photo, cell.frame.width * width, cell.frame.height * height, cell.transform)} onLoad={loaded} onError={failed} /></View>))}
    {request.part.drawing && <View style={StyleSheet.absoluteFill}><Drawing strokes={request.composition.layers.filter((layer): layer is Extract<Layer, { kind: 'stroke' }> => layer.kind === 'stroke')} /></View>}
    {request.part.layers.map(layer => <ObjectFrame key={layer.id} transform={layer.transform} objectWidth={layer.width * width} width={width} height={height}><ObjectContent layer={layer} width={width} height={height} onError={failed} onLoad={() => loaded(`layer:${layer.id}`)} /></ObjectFrame>)}
  </View>;
}
const SnapshotRenderer = forwardRef<SnapshotControl, { width: number; height: number; top: number; left: number }>(function SnapshotRenderer({ width, height, top, left }, ref) {
  const [request, setRequest] = useState<Request | null>(null), pending = useRef<(() => void) | null>(null), sequence = useRef(0);
  useImperativeHandle(ref, () => ({ capture(composition, part, signal) {
    checkAbort(signal); pending.current?.();
    return new Promise<string>((resolve, reject) => {
      let done = false;
      const complete = (error?: Error, uri?: string) => { if (done) return; done = true; clearTimeout(timer); signal.removeEventListener('abort', abort); pending.current = null; setRequest(null); if (error) reject(error); else resolve(uri!); };
      const abort = () => complete(new Error('EXPORT_CANCELLED'));
      const timer = setTimeout(() => complete(new Error('Sahne hazırlanırken zaman aşımı oluştu.')), 20000);
      pending.current = abort; signal.addEventListener('abort', abort, { once: true });
      setRequest({ id: ++sequence.current, composition, part, resolve: uri => { if (done) releaseCapture(uri); else complete(undefined, uri); }, reject: error => complete(error) });
    });
  } }), []);
  useEffect(() => () => pending.current?.(), []);
  return request ? <View pointerEvents="none" style={{ position: 'absolute', top, left }}><Surface key={request.id} request={request} width={width} height={height} /></View> : null;
});
export default SnapshotRenderer;
