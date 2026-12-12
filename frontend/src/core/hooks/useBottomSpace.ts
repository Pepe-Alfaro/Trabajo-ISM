import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function useBottomSpace(extra = 16): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 12) + extra;
}
