# Duyona Stories V1 — Phase 01

This module is written from scratch after cleanup commit `9ce7fa3`. It does not
import the former Story, looklive or next implementations. The retirement tests
continue to forbid old screens, routes, API calls and native modules in the app.

## Phase boundary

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

Only `index.ts` is the application-facing entry. Modules import domain files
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

Temporary local files will belong to a per-session directory. Cancellation,
unmount and retry must clean up only that session's files, never original camera
roll assets or existing user data. No draft migration/deletion runs in Phase 01.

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
