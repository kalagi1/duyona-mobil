import { STORY_UI } from '../config';
// Presentation only; persisted sticker schemas and export coordinates stay shared.
export const STICKER_STUDIO = {
  surface: STORY_UI.surface, card: STORY_UI.card, input: STORY_UI.control, border: STORY_UI.panelBorder,
  muted: STORY_UI.muted, accent: '#efb19e', ink: STORY_UI.selected,
} as const;
export const WIDGET_LABELS = { poll: 'Anket', question: 'Soru kutusu', slider: 'Emoji kaydırıcısı', countdown: 'Geri sayım' } as const;
export const WIDGET_PROMPTS = { poll: 'Hangisini seçerdin?', question: 'Aklında ne var?', slider: 'Nasıl hissediyorsun?', countdown: 'Güzel şeyler yakında' } as const;
