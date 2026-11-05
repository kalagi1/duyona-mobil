import { eraseDrawingPrecisely, normalizeDrawingTool } from '../editor/drawingBrushes.js';
import { EDITOR_HISTORY_LIMIT, EDITOR_LAYER_LIMIT, MAX_DRAWING_POINTS, drawingPointCount, normalizeLayer, normalizeEditorDocument, normalizeCrop, normalizeAngle, reorderScene, sameValues, trimRange } from './editorModel.js';
import { eraseDrawing } from '../editor/eraseDrawing.js';
export const STORY_DOCUMENT_VERSION = 2;
export const STORY_CANVAS = Object.freeze({ width: 1080, height: 1920 });
export const newStoryId = () => `story-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const number = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const identityTransform = () => ({ x: 0, y: 0, scale: 1, rotation: 0 });

// Coordinates use the export canvas, never device pixels.
export function createStoryDocument(asset = null) {
  return normalizeEditorDocument({
    version: STORY_DOCUMENT_VERSION, id: newStoryId(), canvas: { ...STORY_CANVAS },
    media: asset ? { uri: asset.uri, previewUri: asset.thumbnailUri || null, type: asset.type === 'video' ? 'video' : 'image',
      width: number(asset.width, 0), height: number(asset.height, 0),
      durationMs: number(asset.duration, 0), mimeType: asset.mimeType || null,
      fit: asset.fit === 'contain' ? 'contain' : 'cover', crop: normalizeCrop(asset.crop),
      transform: { ...identityTransform(), ...asset.transform }, muted: false, trimStartMs: 0, trimEndMs: number(asset.duration, 0) } : null,
    background: '#171416', layers: [], audience: 'public', caption: '', updatedAt: new Date().toISOString(),
  });
}

export function validateStoryDocument(doc) {
  if (doc?.version !== STORY_DOCUMENT_VERSION) throw new Error('Bu hikâye sürümü desteklenmiyor.');
  if (!doc.media?.uri) throw new Error('Önce bir fotoğraf veya video seç.');
  if (!['image', 'video'].includes(doc.media.type)) throw new Error('Desteklenmeyen medya türü.');
  if (!['public', 'close_friends'].includes(doc.audience)) throw new Error('Geçersiz görünürlük seçimi.');
  if (!Array.isArray(doc.layers)) throw new Error('Hikâye katmanları okunamadı.');
  return doc;
}

export function createEditorState(document) {
  return { document: normalizeEditorDocument(document), past: [], future: [], selectedId: null };
}

export function storyEditorReducer(state, action) {
  if (action.documentId && action.documentId !== state.document.id) return state;
  if (action.type === 'attach-photo-export' || action.type === 'attach-video-export') {
    const rebase = document => ({ ...document, photoExport: null, videoExport: null, media: { ...document.media, originalUri: document.media.originalUri || document.media.uri, uri: action.sourceUri || document.media.uri, ...(action.coverUri && document.media.coverUri === state.document.media.coverUri && document.media.coverTimeMs === state.document.media.coverTimeMs ? {coverUri:action.coverUri} : {}) } });
    return { ...state, document: { ...rebase(state.document), [action.type === 'attach-video-export' ? 'videoExport' : 'photoExport']: action.artifact }, past: state.past.map(rebase), future: state.future.map(rebase) };
  }
  if (action.type === 'restore') return action.state;
  if (action.type === 'load') return createEditorState(action.document);
  if (action.type === 'clear-notice') return { ...state, notice: null };
  if (action.type === 'select') return { ...state, selectedId: action.id };
  if (action.type === 'undo') {
    if (!state.past.length) return state;
    return { document: (state.past.at(-1).photoExport || state.past.at(-1).videoExport) ? { ...state.past.at(-1), photoExport: null, videoExport: null } : state.past.at(-1), past: state.past.slice(0, -1), future: [state.document, ...state.future], selectedId: null };
  }
  if (action.type === 'redo') {
    if (!state.future.length) return state;
    return { document: (state.future[0].photoExport || state.future[0].videoExport) ? { ...state.future[0], photoExport: null, videoExport: null } : state.future[0], past: [...state.past, state.document], future: state.future.slice(1), selectedId: null };
  }
  let document = state.document;
  switch (action.type) {
    case 'patch': { if (sameValues(document, { ...document, ...action.patch })) return state; document = { ...document, ...action.patch, version: document.version, id: document.id }; break; }
    case 'media': {
      const patch = { ...action.patch }; delete patch.uri;
      if (patch.transform) patch.transform = { ...document.media.transform, ...patch.transform, rotation: normalizeAngle(patch.transform.rotation ?? document.media.transform.rotation) };
      if (patch.crop) patch.crop = normalizeCrop(patch.crop);
      if (sameValues(document.media, { ...document.media, ...patch })) return state;
      document = { ...document, media: { ...document.media, ...patch } }; break;
    }
    case 'hydrate-media': { const media = { ...document.media, ...action.patch, uri: document.media.uri }; if (!media.trimEndMs) media.trimEndMs = media.durationMs; if (sameValues(document.media, media)) return state; return { ...state, document: { ...document, media } }; }
    case 'trim': { const media = { ...document.media, ...trimRange(document.media, action.start, action.end) }; if (sameValues(document.media,media)) return state; document = { ...document, media }; break; }
    case 'reorder-scene': document = reorderScene(document, action.id, action.offset); break;
    case 'drawing-settings': { const settings = normalizeDrawingTool({ ...(document.drawingTool || {}), ...action.patch }); if (sameValues(document.drawingTool, settings)) return state; document = { ...document, drawingTool: settings }; break; }
    case 'erase-precise': { const layers = eraseDrawingPrecisely(document.layers, action.points, action.radius); if (layers === document.layers) return state; if (drawingPointCount(layers) > MAX_DRAWING_POINTS) return { ...state, notice: 'Çizim ayrıntı sınırına ulaştı. Bazı çizimleri temizleyip tekrar dene.' }; document = { ...document, layers }; break; }
    case 'clear-drawing': if (!document.layers.some(l=>l.type==='drawing')) return state; document = { ...document, layers: document.layers.filter(l => l.type !== 'drawing') }; break;
    case 'erase': { const layers = eraseDrawing(document.layers, action.points, action.radius, newStoryId); if (layers === document.layers) return state; if (layers.length > EDITOR_LAYER_LIMIT || drawingPointCount(layers) > MAX_DRAWING_POINTS) return { ...state, notice: 'Çizim ayrıntı sınırına ulaştı. Bazı çizimleri temizleyip tekrar dene.' }; document = { ...document, layers }; break; }
    case 'add-layer': {
      if (document.layers.length >= EDITOR_LAYER_LIMIT || document.layers.some(l => l.id === action.layer.id) || !['text','drawing','sticker'].includes(action.layer.type)) return state;
      const layer = normalizeLayer({ ...action.layer, zIndex: Math.max(document.media?.zIndex || 0, ...document.layers.map(l => l.zIndex || 0)) + 1 }, document.layers.length);
      if (layer.type === 'drawing' && drawingPointCount(document.layers) + layer.points.length > MAX_DRAWING_POINTS) return state;
      document = { ...document, layers: [...document.layers, layer] }; break;
    }
    case 'update-layer': {
      const old = document.layers.find(l => l.id === action.id);
      if (!old || sameValues(old, { ...old, ...action.patch })) return state;
      document = { ...document, layers: document.layers.map(layer => layer.id === action.id ? normalizeLayer({ ...layer, ...action.patch, id: layer.id, type: layer.type }) : layer) }; break;
    }
    case 'delete-layer': if (!document.layers.some(l=>l.id===action.id)) return state; document = { ...document, layers: document.layers.filter(layer => layer.id !== action.id) }; break;
    default: return state;
  }
  if (document === state.document) return state;
  if (document.photoExport || document.videoExport) document = { ...document, photoExport: null, videoExport: null };
  return { document: { ...document, updatedAt: new Date().toISOString() }, past: [...state.past.slice(-(EDITOR_HISTORY_LIMIT - 1)), state.document], future: [], selectedId: action.type === 'delete-layer' ? null : state.selectedId };
}
