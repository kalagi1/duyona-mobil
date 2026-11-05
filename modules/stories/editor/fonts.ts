import { Platform } from 'react-native';
import type { TextStyle } from 'react-native';
const ios: Record<string, string> = { classic: 'Helvetica Neue', modern: 'AvenirNext-DemiBold', serif: 'Georgia', typewriter: 'Courier', handwritten: 'Noteworthy' };
const android: Record<string, string> = { classic: 'sans-serif', modern: 'sans-serif-condensed', serif: 'serif', typewriter: 'monospace', handwritten: 'cursive' };
export const fontStyle = (id: string): TextStyle => ({ fontFamily: (Platform.OS === 'ios' ? ios : android)[id] || undefined });
