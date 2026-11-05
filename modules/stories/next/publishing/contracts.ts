import type { StoryAudience, StoryExportArtifact } from '../core/types';

/** Relative to the existing authenticated API base; never use POST /stories. */
export const STORY_PUBLISHING_ENDPOINTS = Object.freeze({
  capabilities: '/stories/publishing-capabilities',
  uploads: '/stories/uploads',
  uploaded: (key: string) => `/stories/uploads/${encodeURIComponent(key)}`,
  publish: '/stories/publish',
  receipt: (key: string) => `/stories/publications/${encodeURIComponent(key)}`,
});
export interface StoryPublishingCapabilities {
  readonly protocol_version: 1;
  readonly owner_id: number;
  readonly max_bytes: number;
  readonly max_items: number;
  readonly image_mimes: readonly string[];
  readonly video_supported: boolean;
  readonly audiences: readonly { readonly value: StoryAudience; readonly label: string }[];
  readonly close_friends_count: number;
  readonly close_friends_management: boolean;
}
export interface StoryUploadRequest {
  readonly owner_id: number;
  /** Persist before the first attempt; reuse after ambiguous network outcomes. */
  readonly client_upload_id: string;
  readonly artifact: StoryExportArtifact;
}
export interface StoryUploadReceipt {
  readonly id: number;
  readonly owner_id: number;
  readonly client_upload_id: string;
  readonly media_type: 'image' | 'video';
  readonly mime: string;
  readonly size: number;
  readonly sha256: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}
export interface StoryPublishRequest {
  readonly owner_id: number;
  readonly client_publish_id: string;
  readonly upload_id: number;
  readonly sequence_id: string;
  readonly sequence_index: number;
  readonly sequence_total: number;
  readonly audience: StoryAudience;
  readonly caption: string;
}
export interface StoryPublicationReceipt {
  readonly status: 'published';
  readonly owner_id: number;
  readonly client_publish_id: string;
  readonly story_id: number;
  readonly story: Readonly<Record<string, unknown>>;
}
/** Deleted receipts are HTTP 410, not a successful receipt with a null story. */
export interface StoryPublishingFailure {
  readonly status: 401 | 403 | 404 | 409 | 410 | 422 | 426 | 429 | 503 | 507;
  readonly message: string;
}
/** Adapter boundary only. Phase 01 supplies no HTTP implementation or publisher. */
export interface StoryPublishingApi {
  capabilities(signal: AbortSignal): Promise<StoryPublishingCapabilities>;
  upload(request: StoryUploadRequest, signal: AbortSignal): Promise<StoryUploadReceipt>;
  uploaded(key: string, signal: AbortSignal): Promise<StoryUploadReceipt>;
  publish(request: StoryPublishRequest, signal: AbortSignal): Promise<StoryPublicationReceipt>;
  receipt(key: string, signal: AbortSignal): Promise<StoryPublicationReceipt>;
}
