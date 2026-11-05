import { storyDocumentIssues } from './document';
import { isCurrentExport } from './exportResult';
import type { StoryDocument, StoryExportResult } from './types';

export type ComposerPhase = 'CAMERA' | 'GALLERY' | 'PREVIEW' | 'EDITOR' | 'EXPORT' | 'PUBLISH';
export type ComposerIssue = 'permission-denied' | 'media-missing' | 'invalid-document' | 'export-failed' | 'interrupted' | 'unavailable' | 'draft-failed';
export interface ComposerState {
  readonly phase: ComposerPhase;
  readonly documents: readonly StoryDocument[];
  readonly preview: StoryDocument | null;
  readonly previewReturn: 'CAMERA' | 'GALLERY';
  readonly foreground: boolean;
  readonly issue: ComposerIssue | null;
  readonly exportResults: readonly StoryExportResult[];
  readonly operation: { readonly id: number; readonly kind: 'export' | 'draft' } | null;
  readonly generation: number;
  readonly exitRequested: boolean;
  readonly finished: boolean;
}
export type ComposerEvent =
  | { type: 'OPEN_CAMERA' | 'OPEN_GALLERY' | 'BACK' | 'CANCEL' | 'KEEP_EDITING' | 'CONFIRM_EXIT' | 'EDIT_PREVIEW' | 'RETAKE' | 'RETURN_TO_PREVIEW' | 'START_EXPORT' | 'SAVE_DRAFT' | 'CLEAR_ISSUE' }
  | { type: 'MEDIA_READY'; document: StoryDocument }
  | { type: 'UPDATE_DOCUMENT'; document: StoryDocument }
  | { type: 'APP_STATE'; active: boolean }
  | { type: 'PROBLEM'; issue: ComposerIssue }
  | { type: 'EXPORT_FINISHED'; operationId: number; results: readonly StoryExportResult[] }
  | { type: 'DRAFT_FINISHED'; operationId: number; ok: boolean };

export const initialComposerState = (source: 'camera' | 'gallery' = 'camera'): ComposerState => ({
  phase: source === 'gallery' ? 'GALLERY' : 'CAMERA', documents: [], preview: null,
  previewReturn: source === 'gallery' ? 'GALLERY' : 'CAMERA', foreground: true,
  issue: null, exportResults: [], operation: null, generation: 0, exitRequested: false, finished: false,
});

function requestExit(state: ComposerState): ComposerState {
  return state.documents.length || state.preview
    ? { ...state, exitRequested: true }
    : { ...state, finished: true };
}

export function composerReducer(state: ComposerState, event: ComposerEvent): ComposerState {
  if (state.finished) return state;
  if (event.type === 'APP_STATE') {
    if (state.foreground === event.active) return state;
    return { ...state, foreground: event.active, ...(state.operation ? {
      phase: state.operation.kind === 'export' ? 'EDITOR' as const : state.phase,
      operation: null, issue: 'interrupted' as const,
    } : {}) };
  }
  if (!state.foreground) return state;
  if (event.type === 'KEEP_EDITING') return { ...state, exitRequested: false };
  if (event.type === 'CONFIRM_EXIT') return state.exitRequested ? { ...state, finished: true, operation: null } : state;
  if (state.exitRequested) return state;
  if (event.type === 'BACK' || event.type === 'CANCEL') {
    // Invalidate the operation before accepting any late result.
    if (state.operation) return { ...state, phase: 'EDITOR', operation: null, issue: 'interrupted' };
    if (event.type === 'CANCEL') return requestExit(state);
    if (state.phase === 'PREVIEW') return { ...state, phase: state.previewReturn, preview: null, issue: null };
    if (state.phase === 'GALLERY') return { ...state, phase: state.documents.length ? 'EDITOR' : 'CAMERA', issue: null };
    if (state.phase === 'EDITOR') return { ...state, phase: 'CAMERA', issue: null };
    if (state.phase === 'PUBLISH') return { ...state, phase: 'EDITOR', issue: null };
    return requestExit(state);
  }
  if (event.type === 'EXPORT_FINISHED') {
    if (state.operation?.kind !== 'export' || state.operation.id !== event.operationId) return state;
    const results = state.documents.map(document => {
      const matches = event.results.filter(result => result.documentId === document.id && result.revision === document.revision);
      const result = matches.length === 1 ? matches[0] : undefined;
      return result && (result.status !== 'success' || isCurrentExport(result, document)) ? result : {
        documentId: document.id, revision: document.revision, status: 'failed' as const, message: 'Geçerli çıktı bulunamadı.',
      };
    });
    const success = results.every(result => result.status === 'success');
    return { ...state, phase: success ? 'PUBLISH' : 'EDITOR', operation: null, exportResults: results, issue: success ? null : 'export-failed' };
  }
  if (event.type === 'DRAFT_FINISHED') {
    return state.operation?.kind === 'draft' && state.operation.id === event.operationId
      ? { ...state, operation: null, issue: event.ok ? null : 'draft-failed' } : state;
  }
  if (state.operation) return state;
  switch (event.type) {
    case 'RETAKE': return state.phase === 'PREVIEW' ? { ...state, phase: state.previewReturn, preview: null, issue: null } : state;
    case 'RETURN_TO_PREVIEW': {
      const preview = state.documents[state.documents.length - 1];
      return state.phase === 'EDITOR' && preview ? { ...state, phase: 'PREVIEW', preview, previewReturn: preview.media.source === 'camera' ? 'CAMERA' : 'GALLERY', documents: state.documents.slice(0, -1), exportResults: [] } : state;
    }
    case 'CLEAR_ISSUE': return { ...state, issue: null };
    case 'PROBLEM': return { ...state, issue: event.issue };
    case 'OPEN_GALLERY': return ['CAMERA', 'EDITOR'].includes(state.phase) ? { ...state, phase: 'GALLERY', issue: null } : state;
    case 'OPEN_CAMERA': return state.phase === 'GALLERY' ? { ...state, phase: 'CAMERA', issue: null } : state;
    case 'MEDIA_READY':
      if (!['CAMERA', 'GALLERY'].includes(state.phase)) return state;
      if (storyDocumentIssues(event.document).length) return { ...state, issue: 'invalid-document' };
      if (state.documents.length >= 10 || state.documents.some(doc => doc.id === event.document.id)) return state;
      return { ...state, phase: 'PREVIEW', preview: event.document, previewReturn: state.phase as 'CAMERA' | 'GALLERY', issue: null };
    case 'EDIT_PREVIEW':
      return state.phase === 'PREVIEW' && state.preview ? { ...state, phase: 'EDITOR', documents: [...state.documents, state.preview], preview: null, exportResults: [] } : state;
    case 'UPDATE_DOCUMENT': {
      const previous = state.documents.find(doc => doc.id === event.document.id);
      if (state.phase !== 'EDITOR' || !previous) return state;
      if (storyDocumentIssues(event.document).length || event.document.revision <= previous.revision) return { ...state, issue: 'invalid-document' };
      return { ...state, documents: state.documents.map(doc => doc.id === event.document.id ? event.document : doc), exportResults: [], issue: null };
    }
    case 'START_EXPORT':
    case 'SAVE_DRAFT': {
      if (state.phase !== 'EDITOR' || !state.documents.length) return state;
      if (state.documents.some(doc => storyDocumentIssues(doc).length)) return { ...state, issue: 'invalid-document' };
      const id = state.generation + 1, kind = event.type === 'START_EXPORT' ? 'export' : 'draft';
      return { ...state, phase: kind === 'export' ? 'EXPORT' : state.phase, operation: { id, kind }, generation: id, issue: null };
    }
    default: return state;
  }
}
