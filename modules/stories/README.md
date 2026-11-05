# Duyona Stories V1

This module is written from scratch after cleanup commit `9ce7fa3`. It does not
import the former Story, looklive or next implementations. The retirement tests
continue to forbid old screens, routes, API calls and native modules in the app.

## Phase 01 foundation boundary

Implemented: typed composition model, selection/composition/export-metadata
validation, revision tracking, activity calculation, isolated tests and a pure
Hermes smoke probe. Camera, gallery, editor, collage, export, upload and viewer
**implementations are not delivered in this phase**. Their contracts are explicit;
there are no fake successful adapters, preview screens, routes or network calls.
Importing the module cannot request permissions, write storage, upload media or
change existing application state.

## Structure and dependencies

| Area | Owns | Later implementation boundary |
| --- | --- | --- |
| core | Media identity, 9:16 composition, revisions | Pure TypeScript; no React/native/backend imports |
| camera | Facing, flash, capture and permission states | Existing Expo Camera; component ref and capture lifecycle stay here |
| gallery | Pagination, access status, valid selection | Existing Expo Media Library; three columns, 4:5 cells; limited-library support |
| editor | Ordered text, sticker and drawing layers | React Native gestures/Reanimated; single canonical scene |
| collage | 2–6 photo cells, template ID, local transforms | Preset templates; cover crop and per-cell clipping |
| export | Cancellable exporter and file metadata validation | Real image rasterization / native video compositing, both consuming the same scene |
| publish | Audience, request identity, progress/error states | Authenticated backend adapter; confirmed server receipt |
| viewer | Published items, active lifetime, playback state, reply intent | Expo Video, server likes and existing DM services |

`index.ts` remains the pure domain entry. Phase 02 route adapters import their
feature screen directly; the home imports the dedicated navigation entry. Modules import domain files
directly rather than importing their own barrel. There is no global provider,
service locator, event bus, duplicate API client or persistence framework.

## Data flow

Camera (entry) or gallery -> local media -> composition -> editor -> real export
-> upload/confirmation -> viewer.

One photo/video enters the editor directly. Multiple photos form one collage and
one published item. Mixed photo/video selection is rejected. There is no separate
preview screen. A selection is not an export result.

All scene coordinates use the 1080×1920 reference canvas. Media dimensions are
required and normalized for orientation by the acquisition adapter. Layer order
is z-order. Each collage cell clips its own photo and transforms. Brush/eraser
operations affect only the drawing plane. Text has explicit wrap width; stickers have explicit width/height for identical
export layout and viewer hit regions. Text uses stable font IDs resolved by
the editor/export implementations, independently of the old font preset system.

Any edit produces a new revision. Upload must reject output from an older revision.
Export checks here validate metadata only; the real exporter must stat/decode the
file, verify output dimensions, duration/audio and baked overlays. Animated GIFs
require video output even over a photo. Their duration policy and provider will be
settled in the sticker/export phases, without silently flattening an animation.

Local captures belong to a per-session directory. Phase 02 preserves completed
captures across cancellation/unmount and app restarts. No automatic deletion or
migration touches original camera-roll assets or existing user data. Future
explicit discard/cleanup must remain confined to this namespace.

## Backend integration gate

The local backend checkout contains `/stories`, like/seen endpoints and an
upload/publish/receipt protocol. This is source evidence, **not verification that
the deployed API supports it**. No network mutation was made in this phase.
The publish phase must verify live capabilities and response shapes before
implementing an adapter; it must not revive the old caption-metadata protocol or
fallback to simulated success. Reuse the existing authenticated application API
client at the adapter boundary. Verify request-id idempotency and retry after an
ambiguous timeout with the server before enabling publish.

The server authorizes public/close-friends visibility and enforces expiration.
The client also hides items at the earlier of server expiry and creation +24h,
using server-adjusted time. No expiry process deletes user data on this client.
Interactive mention/location/link metadata must accompany the baked media as a
versioned server payload; pixels alone cannot preserve clickable targets.
Replies go through the existing direct-message services with a Story reference;
verify backend support for this reference before enabling the action. Story
comments are not the reply channel.

## Next phases

1. Camera/gallery lifecycle on physical iPhone (permissions, capture, iCloud assets).
2. Direct editor + collage, text/stickers/drawing, video playback and audio.
3. Actual photo/video export; compare exported frames with editor composition.
4. Real upload/receipt, audiences, errors/retries, 24h feed, viewer/likes and DM replies.

Every phase requires device evidence. A type/interface or mocked test is not
acceptance of camera, export, upload or playback behavior. V1 excludes licensed
music, polls/questions/quizzes, advanced trimming, archive/highlights and detailed
viewer analytics. Brand color: `#B55239`.

## Verification

- `npm run test:stories` — domain and architecture tests.
- `npm run typecheck:stories` — independent strict module type checking.
- `npm run lint:stories` — module lint.
- `node --test tests/*.test.cjs tests/*.test.mjs` — existing app regressions.
- `node scripts/qa/stories-device-smoke.cjs` — execute the same pure smoke probe in
  the connected Duyona development client's Hermes runtime, using Metro inspector.
  This opens no Story UI and does not access user data or the backend.

The device probe only verifies Phase 01's pure runtime rules in Hermes. Native
camera, gallery, export, publishing and viewer device tests remain future work.

### Phase 01 verification record — 2026-11-05

- Cleanup audit: passed before adding the new module; legacy-route/import guard
  remains in the regression suite (the new module directory is now allowed).
- Foundation tests: 8/8; existing app regressions: 106/106.
- Strict module TypeScript and module ESLint: passed.
- Physical iPhone 13: existing Duyona development client launched successfully;
  the probe confirmed Hermes and passed all six pure foundation checks.
- No production routes/screens, package dependencies, native modules, backend
  writes, storage migrations or user-data mutations were added.

## Phase 02 camera

`/story` mounts the new `camera/CameraScreen`; `/story/editor` is the future
editor route with a temporary 9:16 media surface. Home exposes `Hikâyen +`.
No old Story implementation or backend endpoint is imported.

- Tap captures a photo; hold starts video, release stops (60-second native cap).
- Camera/flash/zoom use Expo Camera 57. iOS keeps photo and movie outputs on
  one session; Android switches native modes and waits for camera readiness.
- Camera permission is requested on entry; microphone permission only for video.
  After first granting microphone access, press and hold again.
- The system gallery picker selects one real photo/video. The custom gallery,
  collage, editor tools, export, upload and Viewer are outside this phase.
- `captureController` implements the shared camera contract, serializes capture,
  retains media on save failure and retries without another capture. Leaving
  the app stops recording; late completions save without navigating after unmount.
- `storage/captures` copies to Documents/duyona-stories-v1/captures, validates
  nonempty files, writes the Phase 01 composition and keeps a latest-session
  pointer. `Son çekim` recovers it after restart. Originals are never moved.
- Video is copied before native metadata inspection; oriented dimensions come
  from a decoded thumbnail. Decoder failures leave that incoming file on disk.
  Raw incoming-file recovery UI and storage cleanup are not implemented.
- Temporary video playback has actual play/pause and audio controls. This is
  source media in an editor canvas, not an exported or published Story.

The SDK API reference is https://docs.expo.dev/versions/v57.0.0/sdk/camera/.
Implementation was also checked against the installed native source and types.
See `docs/qa/stories-phase02-camera.md` for checks and device limitations.

## Phase 03 gallery and collage preparation

The camera's gallery shortcut now pushes `/story/gallery`. Camera capture,
recording, flash and zoom behavior remains in its existing controller. Permission
state is refreshed when returning from Settings; video teardown tolerates a
player that Expo has already released.

- `gallery/library` uses the SDK 57 class-based MediaLibrary API, lightweight
  metadata pages of 60 and native photo/video thumbnails. Full-size resolution
  runs only after selection; HEIC/EXIF photos are normalized to real local JPEGs.
- `gallery/pager` rejects stale album results, serializes page requests, retries
  failures and deduplicates results. The three-column FlatList virtualizes 4:5 cells.
- `gallery/model` owns ordered selection, six-photo limit and access mapping.
  Limited access has a system management action; denied access has a retry/settings
  path. Changes to library access refresh the displayed assets.
- One item enters the same editor directly. Two to six photos become one durable
  collage composition, preserving selection order.
- `collage/templates` supplies two tiling templates per photo count.
  `EditorScreen` renders them inside the same 9:16 editor route and supports
  cell-local drag/pinch, clipped to the cell. Scale is bounded to 1–4× and panning
  cannot reveal empty cell edges. Phase 04 template changes preserve stored placement.
- `storage/compositionWriter` serializes/coalesces placement saves and exposes
  failure/retry. The original capture manifest and all original media remain intact.
- No detailed Phase 04 tools, export, upload, backend mutations or new packages.

Device QA: `node scripts/qa/stories-gallery-device-smoke.cjs` reads native
metadata/albums. Explicit `--prepare-collage` copies six accessible photos to a
new local test session and restores the previous latest pointer if unchanged by
the user. `--prepare-video` resolves and decodes a real library video locally.
Neither command simulates user gestures or publishes anything.

See `docs/qa/stories-phase03-gallery.md` for physical-device evidence and
unverified gesture/permission/cloud scenarios.

## Phase 04 editor

The former temporary single-media view and Phase 03 collage-only view are
replaced by one `editor/EditorScreen` at the existing `/story/editor` route.
Camera/gallery capture and selection code remains unchanged.

- One full-screen surface contains a precise 9:16 canvas for photo, video and
  collage. Transparent controls sit over the canvas.
- `TransformSurface` handles selection, drag, pinch and rotation. Movement is
  local during a gesture; release/termination commits one undo step. Single
  media can scale to 0.25–6×; collage media keeps coverage inside its clipped cell.
- `switchCollageTemplate` changes cell rectangles only. Cell identities, source
  URIs, transforms and existing layers survive switching and switching back.
  Clamping for the current cell is a render/gesture rule, not a destructive rewrite.
- `history` stores up to 60 undo steps per editor visit. Undo, redo and cancel
  always advance storage revision. A new edit invalidates redo. Cancel restores
  the scene that was loaded on entry, including its prior saved edits.
- Edits autosave as composition metadata, not exported media. Close offers
  Continue / Cancel changes / Keep and exit. Exit waits for durable save/restore;
  errors retain the scene and expose retry. Originals are never deleted.
- Native video playback is preserved across scene edits. Real playing/status
  events drive the controls; mute belongs to the scene and participates in undo.
  Background/blur pauses playback and released players are handled safely.
- Text, sticker/GIF, music, drawing and media-download tools are visibly disabled
  placeholders with explicit accessibility labels. The two audience buttons
  are disabled and labelled with a “Paylaşım yakında” notice. No export or
  publish adapter is invoked. Phase 05 has not started.

Device QA: `node scripts/qa/stories-editor-device-smoke.cjs <QA-collage-session>`
creates separate local QA sessions, tests history/storage with native files,
checks real native video clock/audio state and restores the previous latest
capture pointer. It does not synthesize UI gestures or publish media.
See `docs/qa/stories-phase04-editor.md` for evidence and remaining physical checks.

## Phase 05 — on-canvas tools

`editor/SceneObject.tsx` renders text/sticker objects with drag, pinch, rotation and
bottom-drop deletion. One completed gesture is one history operation. A tap edits
the existing object; identity and z-order remain stable. `TextTool` offers five
native font families (platform mapping in `fonts.ts`), eight colors, size,
alignment and three background states. Pending text is committed on Done or
abandoned on Cancel. `DrawingPlane` keeps normalized vector strokes; each eraser
masks earlier ink only. Text/stickers render above the drawing plane, which is
above the existing photo/video/collage background. Export must use this plane
ordering, the same font mapping and normalized widths. Single-point strokes have
round caps. GIF layers require animated export, as declared by `needsVideoExport`.

`put-layer` and `delete-layer` actions use the existing bounded history and serial
composition writer. Local `edits.json` persists IDs, transforms, styling, semantic
sticker payloads, stroke samples and GIF file/timing metadata. Deletion/undo never
remove media files needed by redo. GIF files must exist inside their own session's
`stickers/` directory before composition persistence accepts them.

Sticker search uses existing authenticated `/users/search`, and GeoNames data via
Open-Meteo for cities/regions (not nearby businesses or live GPS). Links are
restricted to HTTP(S). These stickers store semantic targets; Phase 05 does not
send mention notifications, publish stories or implement Viewer interaction.

GIPHY sticker search/trending uses `EXPO_PUBLIC_GIPHY_API_KEY`. Add this value to
local `.env`, restart Metro, and reload the development client. No shared/demo key
or fabricated results are included. Missing configuration, request errors, empty
results, rate limits and download failures are visible. Selected GIFs download to
session storage; a GIF parser derives the actual frame count, dimensions and loop
duration. Downloads are limited to 20 MB/30 seconds. Searches are debounced,
cancelled on query changes, and GIF results paginate 24 at a time. Search attribution
is visible. Real GIF search/animation still needs verification with Duyona's key.

QA: `docs/qa/stories-phase05-tools.md` and
`scripts/qa/stories-tools-device-smoke.cjs`. No export/publishing or Phase 06 work.

## Phase 06 — real media export (iOS)

Download now renders the current immutable composition to 1080×1920 JPEG or
H.264/AAC MP4 and commits it to Photos. `export/SnapshotRenderer` shares the
editor's ObjectContent/ObjectFrame, Drawing, fonts and placement functions;
existing view-shot captures static segments. `modules/story-media-export` is a
local Expo module using AVFoundation/CoreImage/ImageIO/Photos. GIFs are decoded
frame by frame between static segments, never silently flattened. No new npm
dependency, upload implementation or second text renderer is introduced.

The exporter owns progress, cancellation, validated output descriptors, temporary
snapshot cleanup and retryable gallery saving. Originals stay untouched. Phase 06.1 tags input pixel buffers as sRGB and encodes standard Rec.709 MP4;
the former iOS 18-only AVFoundation constant is no longer used. The native
implementation targets iOS 16.4; iOS 16/17 runtime acceptance is still pending.
Physical photo/collage/video Save and Photos file identity are verified. Device
transforms persist into export; the user confirmed sticker deletion and undo.
Live GIPHY search still awaits the project API key.
See `docs/qa/stories-phase06-export.md` for evidence, examples and limitations.


Phase 06.1 also normalizes iOS view-shot's bare snapshot paths to file URLs only
when passing them to the encoder. Temporary-file cleanup retains the original
path. Export control tests cover failed capture, permission retry without
rerendering, revision invalidation, duplicate taps and background cancellation.
See `docs/qa/stories-phase061-export-fixes.md` for the latest acceptance evidence
and the Android implementation plan; the Phase 06 report is historical.
