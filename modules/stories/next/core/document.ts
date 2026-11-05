import { STORY_DOCUMENT_SCHEMA, STORY_DOCUMENT_VERSION } from './types';
import type { StoryDocument, StoryMedia, StoryTransform } from './types';

type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue => v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const unit = (v: unknown) => finite(v) && v >= 0 && v <= 1;
const text = (v: unknown, max = 4000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const color = (v: unknown) => typeof v === 'string' && /^#[\da-f]{6}([\da-f]{2})?$/i.test(v);
const range = (v: unknown) => object(v) && unit(v.start) && unit(v.end) && (v.end as number) > (v.start as number);
const transform = (v: unknown) => object(v) && unit(v.x) && unit(v.y) && finite(v.scale) && v.scale > 0 && v.scale <= 20 && finite(v.rotation) && Math.abs(v.rotation) <= 0.5;

export const centeredTransform = (): StoryTransform => ({ x: 0.5, y: 0.5, scale: 1, rotation: 0 });

/** Unknown versions fail closed; migration belongs to compatibility, never validation. */
export function storyDocumentIssues(value: unknown): string[] {
  if (!object(value)) return ['document'];
  const issues: string[] = [];
  const check = (ok: boolean, path: string) => { if (!ok) issues.push(path); };
  check(value.schema === STORY_DOCUMENT_SCHEMA, 'schema');
  check(value.version === STORY_DOCUMENT_VERSION, 'version');
  check(text(value.id, 160), 'id');
  check(Number.isSafeInteger(value.revision) && (value.revision as number) >= 0, 'revision');
  check(value.audience === 'public' || value.audience === 'close_friends', 'audience');
  check(typeof value.caption === 'string' && value.caption.length <= 4000, 'caption');
  const media = value.media;
  if (!object(media)) issues.push('media');
  else {
    check(text(media.id, 160) && text(media.uri, 8192), 'media.source');
    check(media.kind === 'image' || media.kind === 'video', 'media.kind');
    check(media.source === 'camera' || media.source === 'gallery', 'media.origin');
    check(finite(media.width) && media.width > 0 && finite(media.height) && media.height > 0, 'media.size');
    check(finite(media.durationMs) && (media.kind === 'image' ? media.durationMs === 0 : media.durationMs > 0), 'media.durationMs');
    check(typeof media.muted === 'boolean', 'media.muted');
    check(media.fit === 'cover' || media.fit === 'contain', 'media.fit');
    check(range(media.trim), 'media.trim');
    check(media.kind !== 'image' || (object(media.trim) && media.trim.start === 0 && media.trim.end === 1), 'media.imageTrim');
    check(transform(media.transform), 'media.transform');
    if (media.capture !== undefined) {
      const capture = media.capture;
      check(object(capture) && Number.isSafeInteger(capture.bytes) && (capture.bytes as number) > 0 &&
        typeof capture.mime === 'string' && typeof capture.mimeVerified === 'boolean' && typeof capture.hasAudio === 'boolean' &&
        ['portrait', 'landscape', 'square'].includes(String(capture.orientation)) &&
        object(capture.temporary) && text(capture.temporary.ownerId, 160) && capture.temporary.storage === 'app-cache', 'media.capture');
    }
  }
  const scene = value.scene;
  if (!object(scene)) issues.push('scene');
  else {
    check(scene.aspectRatio === 9 / 16, 'scene.aspectRatio');
    check(color(scene.background), 'scene.background');
    if (!Array.isArray(scene.elements) || scene.elements.length > 100) issues.push('scene.elements');
    else {
      const ids = new Set<unknown>();
      scene.elements.forEach((element: unknown, index: number) => {
        const path = `scene.elements[${index}]`;
        if (!object(element)) { issues.push(path); return; }
        check(text(element.id, 160) && !ids.has(element.id), `${path}.id`); ids.add(element.id);
        check(transform(element.transform), `${path}.transform`);
        check(unit(element.width) && element.width !== 0 && unit(element.height) && element.height !== 0, `${path}.size`);
        check(range(element.time), `${path}.time`);
        if (element.kind === 'text') check(text(element.text) && text(element.font, 100) && color(element.color), `${path}.text`);
        else if (element.kind === 'sticker') check(object(element.content) && ['emoji', 'image'].includes(String(element.content.kind)) && text(element.content.value, 8192), `${path}.sticker`);
        else if (element.kind === 'drawing') check(color(element.color) && unit(element.strokeWidth) && element.strokeWidth !== 0 && Array.isArray(element.points) && element.points.length >= 2 && element.points.length <= 10000 && element.points.every((p: unknown) => object(p) && unit(p.x) && unit(p.y)), `${path}.drawing`);
        else issues.push(`${path}.kind`);
      });
    }
  }
  return issues;
}

export function assertStoryDocument(value: unknown): asserts value is StoryDocument {
  const issues = storyDocumentIssues(value);
  if (issues.length) throw new Error(`Geçersiz Story belgesi: ${issues.join(', ')}`);
}

export function createStoryDocument(id: string, media: StoryMedia): StoryDocument {
  const document: StoryDocument = {
    schema: STORY_DOCUMENT_SCHEMA, version: STORY_DOCUMENT_VERSION, id, revision: 0,
    media: { ...media, trim: { ...media.trim }, transform: { ...media.transform } },
    scene: { aspectRatio: 9 / 16, background: '#000000', elements: [] },
    audience: 'public', caption: '',
  };
  assertStoryDocument(document);
  return document;
}
