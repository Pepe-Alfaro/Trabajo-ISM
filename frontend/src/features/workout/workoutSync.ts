import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { useToast } from '@/core/components';

import { useWorkoutStore } from './store';

export function useWorkoutRecovery(): void {
  const recoverOnAppStart = useWorkoutStore((state) => state.recoverOnAppStart);
  const retryPendingFinish = useWorkoutStore((state) => state.retryPendingFinish);
  const hasPendingFinish = useWorkoutStore((state) => state.pendingFinish !== null);

  const dropStaleWorkout = useWorkoutStore((state) => state.dropStaleWorkout);
  const { showToast } = useToast();

  const notifyDropped = useCallback(
    (dropped: boolean) => {
      if (dropped) {
        showToast({ message: 'Se ha cerrado un entreno que ya no estaba activo', type: 'info' });
      }
    },
    [showToast],
  );

  useEffect(() => {
    const recover = () => void recoverOnAppStart().then(notifyDropped);
    if (useWorkoutStore.persist.hasHydrated()) {
      recover();
      return;
    }
    return useWorkoutStore.persist.onFinishHydration(recover);
  }, [recoverOnAppStart, notifyDropped]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') void dropStaleWorkout().then(notifyDropped);
    });
    return () => sub.remove();
  }, [dropStaleWorkout, notifyDropped]);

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
