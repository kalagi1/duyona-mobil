import { STORY_LIFETIME_MS } from '../config';
export type PublishedStory = Readonly<{
  id: string;
  authorId: string;
  mediaUrl: string;
  kind: 'photo' | 'video';
  createdAtMs: number;
  expiresAtMs: number;
  likedByMe: boolean;
}>;
export function isStoryActive(story: PublishedStory, serverNowMs: number): boolean {
  return [serverNowMs, story.createdAtMs, story.expiresAtMs].every(Number.isFinite) &&
    story.createdAtMs <= serverNowMs && serverNowMs < Math.min(story.expiresAtMs, story.createdAtMs + STORY_LIFETIME_MS);
}
export type ViewerState = Readonly<{ storyId: string; paused: boolean; progress: number }>;
export type StoryReply = Readonly<{ storyId: string; recipientId: string; text: string; requestId: string }>;
// Playback uses the actual media duration; photo timing is a viewer policy.
// Replies use the existing DM adapter and recipient, never Story comments.
// Audience authorization and the 24h lifetime MUST also be enforced by the server.
