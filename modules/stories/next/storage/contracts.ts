import type { StoryDocument, StoryDraft } from '../core/types';

/** Reserved for future persistence. No AsyncStorage implementation in Phase 01. */
export const NEXT_DRAFT_STORAGE_KEY = '@duyona_stories_next_drafts_v1';
export interface StoryDraftWriter {
  save(documents: readonly StoryDocument[], signal: AbortSignal): Promise<StoryDraft>;
}
