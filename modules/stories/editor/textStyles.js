// These are existing, bundled font aliases loaded by both the app and exporter.
// The Roboto files contain SIL OFL 1.1 metadata. Legacy layers keep their alias.
export const STORY_TEXT_FONTS = [
  ['Roboto', 'Sade'], ['StoryNeo', 'Duyona'], ['StoryDidot', 'İnce'],
  ['StoryCondensed', 'Dar'], ['StoryType', 'Kompakt'],
  ['StoryMarker', 'Eğik'], ['StorySerif', 'Hafif'],
];
export const STORY_TEXT_COLORS = ['#FFFFFF','#171416','#B55239','#F44336','#FF8A65','#FF9800','#FFD54F','#FFF59D','#8BC34A','#4CAF50','#26A69A','#00BCD4','#4FC3F7','#2196F3','#3F51B5','#7E57C2','#AB47BC','#EC407A','#F48FB1','#D7CCC8'];
export function textTypography(layer, ratio) {
  const fontSize = (layer.fontSize || 72) * ratio;
  return { color: layer.color || '#fff', fontFamily: layer.fontFamily || 'Roboto', fontSize,
    lineHeight: fontSize * (layer.lineHeight || 1.3), fontWeight: layer.bold ? '700' : '400',
    fontStyle: layer.italic ? 'italic' : 'normal', textAlign: layer.align || 'center',
    letterSpacing: (layer.letterSpacing || 0) * ratio, includeFontPadding: false,
    ...(layer.shadow ? { textShadowColor: '#000B', textShadowRadius: 5 * ratio, textShadowOffset: { width: ratio, height: 2 * ratio } } : {}),
  };
}
export function textSurface(layer, ratio) {
  return { backgroundColor: layer.background || 'transparent', borderRadius: 10 * ratio,
    paddingHorizontal: 18 * ratio, paddingVertical: 10 * ratio };
}
export function textBackground(color, mode) {
  if (mode === 'none') return 'transparent';
  let hex = color.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const rgb = [0,2,4].map(index => parseInt(hex.slice(index,index+2),16));
  const linear=rgb.map(value=>{const v=value/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
  const luminance=linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
  const light=(luminance+.05)/.057 > 1.05/(luminance+.05);
  return (light ? '#171416' : '#FFFFFF') + (mode === 'translucent' ? 'B3' : '');
}
export function backgroundMode(background) {
  if (!background || background === 'transparent' || /^#[0-9a-f]{3}0$/i.test(background) || /00$/i.test(background) && background.length === 9) return 'none';
  return background.length === 9 || background.startsWith('rgba') ? 'translucent' : 'solid';
}
// Native content measurements replace this initial wrapping estimate as soon as
// TextInput lays out. Whitespace and explicit empty lines remain part of text.
export function estimateTextHeight(layer) {
  const usable = Math.max(12, (layer.width || 760) - 36);
  const advance = Math.max(1, (layer.fontSize || 72) * .6 + (layer.letterSpacing || 0));
  const lines = String(layer.text || '').split('\n').reduce((sum,line) => sum + Math.max(1,Math.ceil([...line].length * advance / usable)),0);
  return Math.max(90, lines * (layer.fontSize || 72) * (layer.lineHeight || 1.3) + 20);
}
