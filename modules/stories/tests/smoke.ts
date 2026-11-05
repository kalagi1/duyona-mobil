import { STORY_BRAND_COLOR, STORY_LIFETIME_MS, centeredTransform, createComposition, reviseComposition, validateSelection, validateExport, validatePublication, isStoryActive } from '../index';
export function runFoundationSmoke() {
  const checks: string[] = [];
  const check = (name: string, ok: boolean) => { if (!ok) throw new Error(name); checks.push(name); };
  const photo = { kind: 'photo' as const, id: 'smoke-photo', uri: 'file:///synthetic-fixture.jpg', width: 1200, height: 1600 };
  const composition = createComposition('smoke-composition', { kind: 'single', asset: photo, transform: centeredTransform(), muted: true });
  check('brand and 9:16 canvas', STORY_BRAND_COLOR === '#B55239' && composition.canvas.width / composition.canvas.height === 9 / 16);
  validateSelection([photo]);
  check('photo selection', true);
  let rejected = false;
  try { validateSelection([photo, { ...photo, id: 'video', kind: 'video', durationMs: 1000, hasAudio: true }]); } catch { rejected = true; }
  check('mixed-media rejected', rejected);
  const file = { compositionId: composition.id, revision: 0, uri: 'file:///synthetic-output.jpg', mime: 'image/jpeg' as const, width: 1080, height: 1920, bytes: 1, durationMs: null };
  // Synthetic METADATA validation only: no file is read, rendered or uploaded.
  validatePublication({ requestId: 'smoke-request', audience: 'close_friends', composition, file });
  check('publication metadata', true);
  const changed = reviseComposition(composition, { background: composition.background, layers: [] });
  rejected = false;
  try { validateExport(changed, file); } catch { rejected = true; }
  check('stale export rejected', rejected && composition.revision === 0 && changed.revision === 1);
  const story = { id: 'smoke-story', authorId: 'smoke-author', mediaUrl: 'https://invalid.example/media.jpg', kind: 'photo' as const, createdAtMs: 1000, expiresAtMs: 1000 + STORY_LIFETIME_MS, likedByMe: false };
  check('24h expiration boundary', isStoryActive(story, 1001) && !isStoryActive(story, story.expiresAtMs));
  return { passed: true, checks, scope: 'pure foundation; no native/media/backend operations' };
}
