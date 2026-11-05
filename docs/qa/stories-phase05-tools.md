# Duyona Stories — Phase 05

Date: 2026-11-05. Device: physical iPhone 13, iOS 26.6.2, installed Duyona
development client. Scope: new `modules/stories` editor tools only.

## Implemented

- Five native font styles, eight colors, size, alignment, transparent/dark/light
  text backgrounds. Text input edits over the scene; Done commits, Cancel retains
  the previous layer. Tapping a placed layer reopens its tool.
- Emoji, real Duyona mention search, city/region search with real geographic IDs
  and coordinates, validated HTTP(S) link stickers. Sticker width follows content.
- GIPHY sticker search/trending, animated Expo Image rendering, pagination,
  cancellation, errors and durable local downloads. Real GIF bytes supply timing.
  **No GIPHY key is configured: live GIF search and animation are not verified or
  considered completed.** No fake results/demo key are used.
- Brush/color/thickness/eraser. Strokes are normalized vectors. Erasing masks only
  earlier ink; new ink, media and stickers remain intact.
- Drag, pinch, rotation, bottom-drop deletion. Terminated gestures preserve the
  object rather than deleting it. Completed gestures create one undo step.
- All scene edits use existing undo/redo/cancel and durable session storage.
  Text/stickers render above drawing; drawing renders above source media. Export
  must preserve this ordering and native font mapping.
- Existing camera/gallery and photo/video/collage paths preserved. Export, music,
  and publishing retain their explicit unavailable states. Phase 06 not started.

## Automated checks

| Check | Result |
| --- | --- |
| Story tests | 53 / 53 passed |
| General regression tests | 252 / 252 passed |
| Story TypeScript | Passed |
| Story ESLint | Passed |
| iOS bundle/export build | Passed (build validation, not media export) |

New tests cover editing/deleting/undoing all layer types, native-responder callback
logic for tap/pinch/rotation/drop/termination, temporal eraser masks, actual GIF
frame parsing and malformed files, unsafe link rejection, real provider request
contracts, error/missing-key states, session-owned GIF persistence and redo asset
retention. Native boundaries in unit/render tests are mocked; these are not
physical touch tests.

## Physical device checks

`scripts/qa/stories-tools-device-smoke.cjs` invoked real app modules/native storage
through the local Metro inspector, selecting the physical runtime explicitly and
rejecting simulator storage paths. It creates separate local QA copies and restores
the prior latest-session pointer. It does not invoke UI callbacks or publish media.

The attached `stories-phase05-tools.native.json` records six passed checks:
real city lookup, photo/collage/video overlay persistence and undo/redo, honest
missing-key handling, and preservation of the original QA session. The real
Duyona user search also returned five valid users; selected mention metadata
survived device storage/reload. No source or camera-roll media was modified.

Real iPhone screenshots show the saved photo, collage and video scenes with text,
emoji, location, link, mention and vector ink. The gap in the ink confirms native
SVG eraser masking. Screenshots are stored outside Git because they contain the
user's personal media. These are device-rendered saved QA scenes, not screenshots
claiming that an automated physical finger gesture was performed.

## Remaining verification

- Configure Duyona's GIPHY API key and verify live search, animated selection,
  download/reopen and interrupted network on the iPhone.
- Physical keyboard editing, all five font appearances, pinch/rotate/delete and
  drawing touch ergonomics require hands-on device acceptance. Gesture algorithms
  and native rendering/storage have been tested separately.
- Location search is cities/regions, not a nearby-business database.
- Mention/link semantics are saved for later Viewer/publishing phases; this phase
  does not send mention notifications or make a published Story link interactive.

References: [GIPHY API](https://developers.giphy.com/docs/api/),
[Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api).
