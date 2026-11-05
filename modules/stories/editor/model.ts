import type { LayerAnimation } from './animation';
// Positions/sizes are fractions of the 9:16 canvas; rotation is in radians.
// The same scene coordinates must be used by the editor and both exporters.
export type Transform = Readonly<{
  x: number;
  y: number;
  scale: number;
  rotation: number;
}>;
export type Point = Readonly<{ x: number; y: number }>;
export type TextMention = Readonly<{ start: number; end: number; userId: string; username: string }>;
export type WidgetTone = 'paper' | 'brand' | 'dark';
export type WidgetContent =
  | Readonly<{ kind:'poll'; label:string; tone:WidgetTone; options:readonly Readonly<{id:string;label:string}>[] }>
  | Readonly<{ kind:'question'; label:string; tone:WidgetTone }>
  | Readonly<{ kind:'slider'; label:string; tone:WidgetTone; emoji:string }>
  | Readonly<{ kind:'countdown'; label:string; tone:WidgetTone; endsAt:string }>;
export type StickerContent =
  | import('../collage/creative/model').PhotoContent
  | WidgetContent
  | Readonly<{ kind: 'chain'; label: string; sourceStoryId?: number }>
  | Readonly<{ kind: 'music'; trackId: string; label: string; artist: string }>
  | Readonly<{ kind: 'emoji'; value: string }>
  | Readonly<{ kind: 'gif'; providerId: string; localUri: string; durationMs: number }>
  | Readonly<{ kind: 'mention'; userId: string; label: string }>
  | Readonly<{ kind: 'location'; placeId: string; label: string; latitude: number; longitude: number }>
  | Readonly<{ kind: 'link'; url: string; label: string }>;
export type StickerAppearance = 'paper' | 'clear' | 'brand' | 'dark';
export type Layer =
  | Readonly<{ id: string; kind: 'text'; transform: Transform; text: string; fontId: string;
      color: string; background: string | null; alignment: 'left' | 'center' | 'right'; fontSize: number; width: number; animation?: LayerAnimation; mentions?: readonly TextMention[] }>
  | Readonly<{ id: string; kind: 'sticker'; transform: Transform; width: number; height: number; content: StickerContent; appearance?: StickerAppearance; animation?: LayerAnimation }>
  | Readonly<{ id: string; kind: 'stroke'; tool: 'brush' | 'eraser'; color: string;
      width: number; points: readonly Point[] }>;
// Strokes form a drawing plane above media, below text/stickers. Within each
// plane, array order defines z-order. Eraser strokes only affect earlier ink,
// never the source media, text or stickers. GIFs require an animated export.
