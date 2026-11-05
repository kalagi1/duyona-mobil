import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo, useSyncExternalStore } from 'react';
import { FEED } from './feed';

const KEY = '@duyona_theme';
let selected = 'Açık';
let started = false;
let revision = 0;
const listeners = new Set();
const emit = () => listeners.forEach(listener => listener());
function subscribe(listener) {
  listeners.add(listener);
  if (!started) {
    started = true;
    const initialRevision = revision;
    AsyncStorage.getItem(KEY).then(value => {
      if (revision === initialRevision && value) { selected = value; emit(); }
    }).catch(() => {});
  }
  return () => listeners.delete(listener);
}
export async function setFeedAppearance(value) {
  await AsyncStorage.setItem(KEY, value);
  revision += 1;
  selected = value;
  emit();
}
const darkColors = {
  ...FEED.colors, background: '#151719', surface: '#202326', hover: '#202326',
  text: '#F1F3F5', secondary: '#BBC3CC', textSoft: '#BBC3CC', border: '#34393F', primary: '#DE9684', liked: '#FF837B',
};
const substitutions = {
  '#FFFFFF': darkColors.background, '#FAFAFA': darkColors.background,
  '#F7F7F9': darkColors.surface, '#F8F8F8': darkColors.surface,
  '#111827': darkColors.text, '#1F2937': darkColors.text, '#222631': darkColors.text,
  '#2A2A2E': darkColors.text, '#1E293B': darkColors.text, '#334155': darkColors.text,
  '#596070': darkColors.text, '#111111': darkColors.text,
  '#475467': darkColors.secondary, '#64748B': darkColors.secondary, '#6B7280': darkColors.secondary,
  '#8A8F9C': darkColors.secondary, '#8891A2': darkColors.secondary, '#98A0AE': darkColors.secondary,
  '#94A3B8': darkColors.secondary, '#E5E7EB': darkColors.border, '#A34A38': darkColors.primary,
};
export function useFeedAppearance() {
  const mode = useSyncExternalStore(subscribe, () => selected, () => 'Açık');
  return mode === 'Koyu' ? darkColors : FEED.colors;
}
// Only shared UI styles are mapped; authored layout colors are never transformed.
export function useFeedStyles(base) {
  const colors = useFeedAppearance();
  return useMemo(() => colors === FEED.colors ? base : Object.fromEntries(
    Object.entries(base).map(([key, style]) => [key, Object.fromEntries(
      Object.entries(style).map(([property, value]) => [property,
        property === 'backgroundColor' && value === FEED.colors.primary ? value :
        typeof value === 'string' && /color/i.test(property) ? substitutions[value.toUpperCase()] || value : value])
    )])
  ), [base, colors]);
}
