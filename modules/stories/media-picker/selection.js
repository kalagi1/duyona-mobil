import { MAX_STORY_SEQUENCE } from '../core/sequence';

export const STORY_SELECTION_LIMIT = MAX_STORY_SEQUENCE;
export const initialPickerSelection = { multi: false, assets: [], notice: null };

export function pickerSelectionReducer(state, action) {
  switch (action.type) {
    case 'mode':
      return { ...state, multi: action.multi, assets: action.multi ? state.assets : state.assets.slice(0, 1), notice: null };
    case 'single': {
      if (state.multi) return state;
      const limit = Math.max(0, Math.min(STORY_SELECTION_LIMIT, action.limit ?? STORY_SELECTION_LIMIT));
      if (!limit) return { ...state, notice: 'Yeni medya eklemek için önce bir seçimi kaldır.' };
      if (state.assets.length === 1 && state.assets[0].id === action.asset.id) return state;
      return { ...state, assets: [action.asset], notice: null };
    }
    case 'toggle': {
      const exists = state.assets.some(asset => asset.id === action.asset.id);
      if (exists) return { ...state, assets: state.assets.filter(asset => asset.id !== action.asset.id), notice: null };
      const limit = Math.max(0, Math.min(STORY_SELECTION_LIMIT, action.limit ?? STORY_SELECTION_LIMIT));
      if (!limit || (state.multi && state.assets.length >= limit)) {
        return { ...state, notice: `En fazla ${limit} medya seçebilirsin. Devam etmek için bir seçimi kaldır.` };
      }
      return { ...state, assets: state.multi ? [...state.assets, action.asset] : [action.asset], notice: null };
    }
    case 'remove':
      return { ...state, assets: state.assets.filter(asset => asset.id !== action.id), notice: null };
    case 'retain':
      return { ...state, assets: state.assets.filter(asset => (action.checkedIds && !action.checkedIds.includes(asset.id)) || action.ids.includes(asset.id)), notice: null };
    case 'notice-read':
      return { ...state, notice: null };
    default:
      return state;
  }
}

export function formatMediaDuration(seconds = 0) {
  const duration = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(duration / 60);
  return `${minutes}:${String(duration % 60).padStart(2, '0')}`;
}
