import * as Haptics from 'expo-haptics';

let lastFeedback = 0;
export function storyHaptic(kind: 'selection' | 'impact' | 'success' | 'error' = 'selection') {
  const now = Date.now();
  if (now - lastFeedback < 70) return;
  lastFeedback = now;
  try {
    const feedback = kind === 'selection' ? Haptics.selectionAsync()
      : kind === 'impact' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : Haptics.notificationAsync(kind === 'success' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
    void feedback.catch(() => {});
  } catch { /* Devices without haptics still complete the interaction. */ }
}
