import { useIsFocused } from '@react-navigation/native';

// The app also hosts Expo Router routes outside its independent navigation tree.
// Those routes use the composer's active flag and AppState for their lifecycle.
export function useStoryFocused(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}
