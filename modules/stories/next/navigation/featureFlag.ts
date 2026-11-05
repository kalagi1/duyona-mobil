export type StoryEntryParams = Readonly<Record<string, string | readonly string[] | undefined>>;

export function storiesNextEnabled(development: boolean, value: string | undefined): boolean {
  return development && value === 'true';
}
/** Explicit opt-in, development builds only. Production always keeps legacy. */
export function isStoriesNextEnabled(): boolean {
  return storiesNextEnabled(__DEV__, process.env.EXPO_PUBLIC_STORIES_NEXT_ENABLED);
}
/** New-story entry only; existing drafts and media keep their legacy adapters. */
export function storyComposerRoute(): '/story' | '/story/next' {
  return isStoriesNextEnabled() ? '/story/next' : '/story';
}
export function resolveStoryExperience(enabled: boolean, params: StoryEntryParams): 'legacy' | 'next' {
  // Legacy drafts and serialized media must keep their existing reader/editor.
  const legacyPayload = ['draft_id', 'camera_uri', 'selected_assets', 'ids', 'story_grid_template'];
  return enabled && !legacyPayload.some(key => Boolean(params[key]?.length)) ? 'next' : 'legacy';
}
