/** Persisted geometry is relative to the scene, time ranges to source duration. */
export const STORY_DOCUMENT_SCHEMA = 'duyona.story.document' as const;
export const STORY_DOCUMENT_VERSION = 1 as const;
export type StoryAudience = 'public' | 'close_friends';
export interface StoryTransform {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** Turns, in [-0.5, 0.5]; independent of device pixels. */
  readonly rotation: number;
}
export interface StoryTimeRange { readonly start: number; readonly end: number }
export interface StoryCaptureMetadata {
  readonly bytes: number;
  readonly mime: string;
  readonly mimeVerified: boolean;
  readonly codec?: string;
  readonly orientation: 'portrait' | 'landscape' | 'square';
  readonly exifOrientation?: number;
  readonly rotationDegrees?: number;
  readonly hasAudio: boolean;
  readonly facing: 'front' | 'back';
  readonly mirrored: boolean;
  readonly temporary: { readonly ownerId: string; readonly storage: 'app-cache'; readonly createdAt: string };
  readonly framing: { readonly aspectRatio: number; readonly crop: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } };
}
export interface StoryMedia {
  readonly id: string;
  readonly uri: string;
  readonly kind: 'image' | 'video';
  readonly source: 'camera' | 'gallery';
  readonly width: number;
  readonly height: number;
  readonly durationMs: number;
  readonly muted: boolean;
  readonly fit: 'cover' | 'contain';
  readonly trim: StoryTimeRange;
  readonly transform: StoryTransform;
  readonly capture?: StoryCaptureMetadata;
}
interface ElementBase {
  readonly id: string;
  readonly transform: StoryTransform;
  readonly width: number;
  readonly height: number;
  readonly time: StoryTimeRange;
}
export type StoryElement = ElementBase & (
  | { readonly kind: 'text'; readonly text: string; readonly color: string; readonly font: string }
  | { readonly kind: 'sticker'; readonly content: { readonly kind: 'emoji' | 'image'; readonly value: string } }
  | { readonly kind: 'drawing'; readonly points: readonly { readonly x: number; readonly y: number }[]; readonly color: string; readonly strokeWidth: number }
);
export interface StoryScene {
  readonly aspectRatio: number;
  readonly background: string;
  /** Array order is draw order. This does not imply a layers panel. */
  readonly elements: readonly StoryElement[];
}
export interface StoryDocument {
  readonly schema: typeof STORY_DOCUMENT_SCHEMA;
  readonly version: typeof STORY_DOCUMENT_VERSION;
  readonly id: string;
  readonly revision: number;
  readonly media: StoryMedia;
  readonly scene: StoryScene;
  readonly audience: StoryAudience;
  readonly caption: string;
}
export interface StoryDraft {
  readonly schema: 'duyona.story.draft';
  readonly version: 1;
  readonly id: string;
  readonly documents: readonly StoryDocument[];
  readonly savedAt: string;
}
export interface StoryExportArtifact {
  readonly uri: string;
  readonly mime: 'image/jpeg' | 'image/png' | 'video/mp4';
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
  readonly coverUri?: string;
  readonly durationMs?: number;
}
export type StoryExportResult = {
  readonly documentId: string;
  readonly revision: number;
} & (
  | { readonly status: 'success'; readonly artifact: StoryExportArtifact }
  | { readonly status: 'failed' | 'cancelled'; readonly message: string }
);
export type StoryPublishingState =
  | { readonly status: 'idle' }
  | { readonly status: 'uploading'; readonly clientUploadId: string }
  | { readonly status: 'uploaded'; readonly uploadId: number; readonly clientUploadId: string }
  | { readonly status: 'publishing' | 'reconciling'; readonly clientPublishId: string }
  | { readonly status: 'published'; readonly storyId: number | null; readonly clientPublishId: string }
  | { readonly status: 'failed'; readonly message: string; readonly retryable: boolean };
