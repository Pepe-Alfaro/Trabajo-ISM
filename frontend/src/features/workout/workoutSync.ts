import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';

import { useWorkoutStore } from './store';

let initialRecoveryTriggered = false;

export function useWorkoutRecovery(): void {
  const recoverOnAppStart = useWorkoutStore((state) => state.recoverOnAppStart);
  const retryPendingFinish = useWorkoutStore((state) => state.retryPendingFinish);
  const hasPendingFinish = useWorkoutStore((state) => state.pendingFinish !== null);

  useEffect(() => {
    if (!initialRecoveryTriggered) {
      initialRecoveryTriggered = true;
      void recoverOnAppStart();
    }
  }, [recoverOnAppStart]);

  useEffect(() => {
    if (!hasPendingFinish) return;

    const unsubscribe = NetInfo.addEventListener((netState) => {
      if (netState.isConnected && netState.isInternetReachable !== false) {
        void retryPendingFinish();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [hasPendingFinish, retryPendingFinish]);
}
