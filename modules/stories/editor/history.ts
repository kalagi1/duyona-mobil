import type { ColorBackground } from '../create/presets';
import { applyCreativeTemplate } from '../collage/creative/model';
import type { FilterSettings } from '../filters/model';
import { reviseComposition, validateComposition, type Background, type Composition } from '../core/composition';
import type { VideoAsset } from '../core/media';
import type { Captions } from '../captions/model';
import type { Music } from '../audio/model';
import type { Layer, Transform } from './model';
import { switchCollageTemplate } from '../collage/templates';
type Scene = Readonly<{ background: Background; layers: readonly Layer[]; music?: Music | null; originalVolume?: number; captions?:Captions|null }>;
export type EditorHistory = Readonly<{ entry: Scene; present: Composition; past: readonly Scene[]; future: readonly Scene[] }>;
export type EditorAction =
  | { type: 'color-background'; background: ColorBackground }
  | { type: 'reorder-layer'; id: string; direction: 'front' | 'back' }
  | { type: 'creative-template'; templateId: string }
  | { type: 'add-layers'; layers: readonly Layer[] }
  | { type: 'filter'; filter: FilterSettings; cellId?: string }
  | { type: 'transform'; cellId?: string; transform: Transform }
  | { type: 'template'; templateId: string }
  | { type: 'video'; asset: VideoAsset }
  | { type: 'captions'; captions: Captions|null }
  | { type: 'mute' }
  | { type: 'audio'; music: Music | null; originalVolume: number; sticker?: Layer }
  | { type: 'put-layer'; layer: Layer }
  | { type: 'delete-layer'; id: string }
  | { type: 'undo' | 'redo' | 'cancel' };
const scene = (value: Composition): Scene => ({ background: value.background, layers: value.layers, music: value.music, originalVolume: value.originalVolume, captions:value.captions });
const equal = (a: Scene, b: Scene) => JSON.stringify(a) === JSON.stringify(b);
export const editorDirty = (value: EditorHistory) => !equal(value.entry, scene(value.present));
export function createEditorHistory(value: Composition): EditorHistory {
  validateComposition(value);
  return { entry: scene(value), present: value, past: [], future: [] };
}
export function editHistory(state: EditorHistory, action: EditorAction): EditorHistory {
  const now = scene(state.present);
  if (action.type === 'cancel') {
    return editorDirty(state) ? { ...state, present: reviseComposition(state.present, state.entry), past: [], future: [] } : state;
  }
  if (action.type === 'undo') {
    const previous = state.past.at(-1);
    return previous ? { ...state, present: reviseComposition(state.present, previous), past: state.past.slice(0, -1), future: [now, ...state.future] } : state;
  }
  if (action.type === 'redo') {
    const next = state.future[0];
    return next ? { ...state, present: reviseComposition(state.present, next), past: [...state.past, now].slice(-60), future: state.future.slice(1) } : state;
  }
  let background = now.background;
  if (action.type === 'color-background' && background.kind === 'color') background = action.background;
  if (action.type === 'video' && background.kind === 'single' && background.asset.kind === 'video') background = { ...background, asset: action.asset };
  if (action.type === 'template' && background.kind === 'collage') background = switchCollageTemplate(background, action.templateId);
  if (action.type === 'mute' && background.kind === 'single' && background.asset.kind === 'video') background = { ...background, muted: !background.muted };
  if (action.type === 'transform' && background.kind !== 'color') {
    background = background.kind === 'single'
      ? { ...background, transform: action.transform }
      : { ...background, cells: background.cells.map(cell => cell.id === action.cellId ? { ...cell, transform: action.transform } : cell) };
  }
  if (action.type === 'filter' && background.kind !== 'color') background = background.kind === 'single' ? { ...background, asset: { ...background.asset, filter: action.filter } } : { ...background, cells: background.cells.map(cell => !action.cellId || cell.id === action.cellId ? { ...cell, photo: { ...cell.photo, filter: action.filter } } : cell) };
  let layers = now.layers;
  if (action.type === 'add-layers') layers = [...layers, ...action.layers];
  if (action.type === 'creative-template') layers = applyCreativeTemplate(layers, action.templateId);
  if (action.type === 'reorder-layer') { const layer = layers.find(l => l.id === action.id); if (layer && layer.kind !== 'stroke') { const rest = layers.filter(l => l.id !== action.id); layers = action.direction === 'front' ? [...rest, layer] : [layer, ...rest]; } }
  if (action.type === 'put-layer') {
    layers = layers.some(layer => layer.id === action.layer.id)
      ? layers.map(layer => layer.id === action.layer.id ? action.layer : layer)
      : [...layers, action.layer];
    const objects = (list: readonly Layer[]) => list.filter(layer => layer.kind !== 'stroke').length;
    const gifs = (list: readonly Layer[]) => list.filter(layer => layer.kind === 'sticker' && layer.content.kind === 'gif').length;
    if (objects(layers) > 20 && objects(layers) > objects(now.layers)) throw new Error('Bir Story’ye en fazla 20 metin veya sticker ekleyebilirsin.');
    if (gifs(layers) > 4 && gifs(layers) > gifs(now.layers)) throw new Error('Bir Story’ye en fazla 4 hareketli GIF ekleyebilirsin.');
  }
  if (action.type === 'delete-layer') layers = layers.filter(layer => layer.id !== action.id);
  let music = now.music, originalVolume = now.originalVolume;
  if (action.type === 'mute' && background.kind === 'single' && !background.muted && originalVolume === 0) originalVolume = 1;
  if (action.type === 'audio') {
    music = action.music; originalVolume = action.originalVolume;
    if (background.kind === 'single' && background.asset.kind === 'video') background = { ...background, muted: originalVolume === 0 };
    layers = layers.filter(layer => layer.kind !== 'sticker' || layer.content.kind !== 'music');
    if (music && action.sticker) layers = [...layers, action.sticker];
    if (layers.filter(layer => layer.kind !== 'stroke').length > 20) throw new Error('Bir Story’ye en fazla 20 metin veya sticker ekleyebilirsin.');
  }
  if (layers.filter(l => l.kind !== 'stroke').length > 20 && layers.length > now.layers.length) throw new Error('Bir Story’ye en fazla 20 öğe ekleyebilirsin.');
  const next = { background, layers, music, originalVolume, captions:action.type==='captions'?action.captions:now.captions };
  if (equal(now, next)) return state;
  return { ...state, present: reviseComposition(state.present, next), past: [...state.past, now].slice(-60), future: [] };
}
