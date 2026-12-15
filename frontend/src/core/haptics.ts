import * as Haptics from 'expo-haptics';

import { useSettings } from '@/core/settings';

function run(effect: () => Promise<void>): void {
  if (!useSettings.getState().haptics) return;
  effect().catch(() => undefined);
}

export const haptics = {
  selection: () => run(() => Haptics.selectionAsync()),
  tap: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
