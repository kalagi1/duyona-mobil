import { newText } from '../editor/tools';

export type ColorBackground = Readonly<{ kind: 'color'; colors: readonly [string] | readonly [string, string] }>;
export const CREATE_BACKGROUNDS: readonly { label: string; value: ColorBackground }[] = [
  { label: 'Koyu yeşil', value: { kind: 'color', colors: ['#102421'] } },
  { label: 'Gece', value: { kind: 'color', colors: ['#192135'] } },
  { label: 'Toprak', value: { kind: 'color', colors: ['#723E36'] } },
  { label: 'Orman', value: { kind: 'color', colors: ['#20433E'] } },
  { label: 'Gün batımı', value: { kind: 'color', colors: ['#492252', '#993F43'] } },
  { label: 'Okyanus', value: { kind: 'color', colors: ['#142850', '#245867'] } },
];

export const CREATE_TEMPLATES = [
  { label: 'Şiir', text: 'Bir an durdum\nve gün usulca\nyerine oturdu.', fontId: 'serif', alignment: 'left', fontSize: .076 },
  { label: 'Alıntı', text: '“Bazen küçük bir adım,\nbütün manzarayı değiştirir.”', fontId: 'classic', alignment: 'center', fontSize: .071 },
  { label: 'Düşünce', text: 'BUGÜN AKLIMDA\n\nKendime hangi konuda\ndaha çok alan açabilirim?', fontId: 'modern', alignment: 'left', fontSize: .063 },
] as const;

export function createTemplateText(template: typeof CREATE_TEMPLATES[number]) {
  const { label: _label, ...style } = template;
  return { ...newText(), ...style };
}
