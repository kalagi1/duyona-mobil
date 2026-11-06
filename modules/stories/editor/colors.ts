export function hsvToHex(hue: number, saturation: number, value: number): string {
  const channel = (offset: number) => {
    const k = (offset + hue / 60) % 6;
    return Math.round((value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase();
}
export function hexToHsv(hex: string) {
  const normalized = hex.replace('#', '');
  const expanded = normalized.length === 3 ? [...normalized].map(c => c + c).join('') : normalized;
  const [r, g, b] = [0, 2, 4].map(index => parseInt(expanded.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  const raw = delta === 0 ? 0 : max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: (raw * 60 + 360) % 360, s: max === 0 ? 0 : delta / max, v: max };
}
export const STORY_COLORS = [
  '#FFFFFF', '#171717', '#B55239', '#192135', '#20433E', '#723E36',
  ...Array.from({ length: 8 }, (_, i) => hsvToHex(0, 0, 1 - i / 7)),
  ...[.4, .75, 1].flatMap(s => Array.from({ length: 16 }, (_, i) => hsvToHex(i * 22.5, s, 1))),
  ...Array.from({ length: 16 }, (_, i) => hsvToHex(i * 22.5, .7, .5)),
].filter((color, index, colors) => colors.indexOf(color) === index);
