// Public module boundary. No startup effects, network calls, persistence or UI.
export { STORY_BRAND_COLOR, STORY_CANVAS, MAX_COLLAGE_PHOTOS, STORY_LIFETIME_MS } from './config';
export { createComposition, reviseComposition, validateComposition, centeredTransform, needsVideoExport } from './core/composition';
export type { Composition, Background } from './core/composition';
export type { MediaAsset, PhotoAsset, VideoAsset } from './core/media';
export type { Layer, Transform, StickerContent } from './editor/model';
export type { Collage, CollageCell } from './collage/model';
export type { CaptureState, CaptureResult, CameraAccess, CameraSettings } from './camera/contracts';
export { validateSelection } from './gallery/selection';
export type { GalleryPage, GalleryAccess } from './gallery/selection';
export { validateExport } from './export/contracts';
export type { CompositionExporter, ExportedFile, ExportProgress } from './export/contracts';
export { validatePublication } from './publish/contracts';
export type { StoryPublisher, PublicationRequest, PublicationState, Audience } from './publish/contracts';
export { isStoryActive } from './viewer/model';
export type { PublishedStory, ViewerState, StoryReply } from './viewer/model';
