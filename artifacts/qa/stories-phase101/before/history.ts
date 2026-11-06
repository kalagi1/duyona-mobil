import { reviseComposition, validateComposition, type Background, type Composition } from '../core/composition';
import type { Layer, Transform } from './model';
import { switchCollageTemplate } from '../collage/templates';
type Scene = Readonly<{ background: Background; layers: readonly Layer[] }>;
export type EditorHistory = Readonly<{ entry: Scene; present: Composition; past: readonly Scene[]; future: readonly Scene[] }>;
export type EditorAction =
  | { type: 'transform'; cellId?: string; transform: Transform }
  | { type: 'template'; templateId: string }
  | { type: 'mute' }
  | { type: 'put-layer'; layer: Layer }
  | { type: 'delete-layer'; id: string }
  | { type: 'undo' | 'redo' | 'cancel' };
const scene = (value: Composition): Scene => ({ background: value.background, layers: value.layers });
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
  if (action.type === 'template' && background.kind === 'collage') background = switchCollageTemplate(background, action.templateId);
  if (action.type === 'mute' && background.kind === 'single' && background.asset.kind === 'video') background = { ...background, muted: !background.muted };
  if (action.type === 'transform') {
    background = background.kind === 'single'
      ? { ...background, transform: action.transform }
      : { ...background, cells: background.cells.map(cell => cell.id === action.cellId ? { ...cell, transform: action.transform } : cell) };
  }
  let layers = now.layers;
  if (action.type === 'put-layer') {
    layers = layers.some(layer => layer.id === action.layer.id)
      ? layers.map(layer => layer.id === action.layer.id ? action.layer : layer)
      : [...layers, action.layer];
  }
  if (action.type === 'delete-layer') layers = layers.filter(layer => layer.id !== action.id);
  const next = { background, layers };
  if (equal(now, next)) return state;
  return { ...state, present: reviseComposition(state.present, next), past: [...state.past, now].slice(-60), future: [] };
}
