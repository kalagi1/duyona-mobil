// Story chrome only. Authored media, drawings and text retain their own colors.
export const STORY = Object.freeze({
  brand: '#B55239',
  paper: '#FAF8F5',
  panel: '#FFFDFB',
  ink: '#312B27',
  muted: '#786D65',
  line: '#E9E1DA',
  soft: '#F3EBE4',
  media: '#111210',
  glass: '#14231BC7',
  white: '#FFFFFF',
  danger: '#B42318',
  touch: 44,
  panelRadius: 24,
  actionRadius: 24,
});

export function storyLibraryColors(colors) {
  return colors.text === '#F1F3F5' ? {
    ...colors, background: '#23211F', surface: '#2C2825', text: '#F6EEE7',
    secondary: '#C0B3A9', border: '#4B423D',
  } : { ...colors, background: STORY.paper, surface: STORY.panel, text: STORY.ink, secondary: STORY.muted, border: STORY.line };
}
