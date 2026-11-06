import type { Layer, StickerContent, StickerAppearance } from './model';
import { isWidget, widgetSize } from '../stickers/widgets';
type Sticker = Extract<Layer, { kind: 'sticker' }>;
export const STICKER_APPEARANCES: StickerAppearance[] = ['paper','clear','brand','dark'];
export function isSemanticSticker(layer: Layer): layer is Sticker & { content: Extract<StickerContent, { kind: 'mention' | 'location' | 'link' | 'music' }> } {
  return layer.kind === 'sticker' && ['mention','location','link','music'].includes(layer.content.kind);
}
function emojiParts(value: string): string[] {
  return [...value.matchAll(/\p{Extended_Pictographic}[\uFE0E\uFE0F\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*)*|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3/gu)].map(match => match[0]);
}
export function emojiValue(input: string): string {
  const value = input.trim();
  if (!value || value.length > 32 || emojiParts(value).join('') !== value.replace(/\s/g,'')) throw new Error('Klavyenden bir emoji seç.');
  return value;
}
export function stickerLook(appearance: StickerAppearance = 'paper') {
  switch (appearance) {
    case 'clear': return { background: 'transparent', color: '#FFFFFF', fontSize: .048, paddingX: .012, paddingY: .012, radius: 0, shadow: true };
    case 'brand': return { background: '#B55239', color: '#FFFFFF', fontSize: .044, paddingX: .036, paddingY: .024, radius: .04, shadow: false };
    case 'dark': return { background: '#171717', color: '#FFFFFF', fontSize: .044, paddingX: .036, paddingY: .024, radius: .04, shadow: false };
    default: return { background: '#FFFFFF', color: '#B55239', fontSize: .044, paddingX: .036, paddingY: .024, radius: .04, shadow: false };
  }
}
function textWidth(text: string, fontSize: number) {
  return Array.from(text).reduce((sum,char) => sum + (/[ilıİj.,'!\s]/.test(char) ? .3 : /[MW@%]/.test(char) ? .88 : char.codePointAt(0)! > 0x2fff ? 1 : .59),0)*fontSize;
}
export function stickerSize(content: StickerContent, appearance: StickerAppearance = 'paper', aspect = 1) {
  if (content.kind === 'photo') return { width: .56, height: .38 };
  if (isWidget(content))return widgetSize(content);
  if (content.kind === 'gif') return { width: .32, height: .32*9/16/Math.max(.2,Math.min(5,aspect)) };
  if (content.kind === 'emoji') {
    const width = Math.min(.76,Math.max(.18,emojiParts(content.value).length*.18));
    return { width, height: .18*9/16 };
  }
  if (content.kind === 'music') return { width: .62, height: .105 };
  if (content.kind === 'chain') return { width: .7, height: .245*9/16 };
  const look = stickerLook(appearance), label = content.kind === 'mention' ? `@${content.label.replace(/^@+/,'')}` : content.label;
  const icon = content.kind === 'mention' ? 0 : look.fontSize*1.35;
  const measured = textWidth(label,look.fontSize);
  const width = Math.max(.2,Math.min(.88,measured+icon+look.paddingX*2));
  const lines = content.kind === 'mention' ? 1 : Math.max(1,Math.min(2,Math.ceil(measured/Math.max(.1,width-icon-look.paddingX*2)-1e-6)));
  return { width, height: (look.fontSize*1.2*lines+look.paddingY*2)*9/16 };
}
export function cycleStickerAppearance(layer: Sticker): Sticker {
  if (!isSemanticSticker(layer)) return layer;
  const appearance = STICKER_APPEARANCES[(STICKER_APPEARANCES.indexOf(layer.appearance || 'paper')+1)%STICKER_APPEARANCES.length];
  return { ...layer, appearance, ...stickerSize(layer.content,appearance) };
}
