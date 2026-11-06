export const STORY_BRAND_COLOR = '#B55239';
export const STORY_CANVAS = { width: 1080, height: 1920 } as const;
export const MAX_COLLAGE_PHOTOS = 6;
export const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;

// Shared presentation for capture, editing and playback. Never used by export.
export const STORY_UI = {
  background: '#090e11',
  surface: '#151719',
  control: '#ffffff12',
  border: '#ffffff24',
  muted: '#aaaab4',
  frameRadius: 24,
  sheetRadius: 20,
  touchSize: 44,
  card: '#ffffff0b',
  cardRadius: 12,
  selected: '#ffffff',
  selectedText: '#141619',
  panelBorder: '#ffffff18',
} as const;
export const STORY_PANEL = {
  backgroundColor: STORY_UI.surface,
  borderRadius: STORY_UI.sheetRadius,
  borderWidth: 1,
  borderColor: STORY_UI.panelBorder,
  marginHorizontal: 8,
  marginBottom: 8,
} as const;
export function storyFrame(width: number, height: number, insets: { top: number; bottom: number }, keyboardHeight = 0) {
  const top = Math.max(insets.top, 12);
  const bottom = Math.max(insets.bottom, 12) + 64 + Math.max(0, keyboardHeight);
  const frameHeight = Math.min(Math.max(0, width) * 16 / 9, Math.max(0, height - top - bottom));
  const frameWidth = frameHeight * 9 / 16;
  return { left: (width - frameWidth) / 2, top, width: frameWidth, height: frameHeight };
}
