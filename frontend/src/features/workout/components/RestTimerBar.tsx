import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBottomSpace } from '@/core/hooks';
import { font, useTheme } from '@/core/theme';

import {
  cancelRestNotification,
  scheduleRestEndNotification,
  triggerRestCompletedHaptic,
} from '../restNotifications';
import { useWorkoutStore } from '../store';
import { formatRestClock } from '../utils';

export function RestTimerBar(): React.JSX.Element | null {
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace();
  const rest = useWorkoutStore((state) => state.rest);
  const adjustRest = useWorkoutStore((state) => state.adjustRest);
  const skipRest = useWorkoutStore((state) => state.skipRest);
  const setRestNotificationId = useWorkoutStore((state) => state.setRestNotificationId);

  const [now, setNow] = useState<number>(() => Date.now());
  const scheduledIdRef = useRef<string | null>(null);
  const restEndsAt = rest?.endsAt ?? null;

  useEffect(() => {
    if (restEndsAt === null) {
      if (scheduledIdRef.current) {
        void cancelRestNotification(scheduledIdRef.current);
        scheduledIdRef.current = null;
      }
      return;
    }

    setNow(Date.now());
    const previousId =
      scheduledIdRef.current ?? useWorkoutStore.getState().rest?.notificationId;
    let cancelled = false;

    void (async () => {
      if (previousId) {
        await cancelRestNotification(previousId);
      }
      if (cancelled) return;
      const newId = await scheduleRestEndNotification(restEndsAt);
      if (cancelled) {
        if (newId) {
          await cancelRestNotification(newId);
        }
        return;
      }
      scheduledIdRef.current = newId;
      setRestNotificationId(newId);
    })();

    return () => {
      cancelled = true;
    };
  }, [restEndsAt, setRestNotificationId]);

  useEffect(() => {
    if (restEndsAt === null) return;

    const checkExpiry = () => {
      const current = Date.now();
      setNow(current);
      if (current >= restEndsAt) {
        scheduledIdRef.current = null;
        if (AppState.currentState === 'active') {
          void triggerRestCompletedHaptic();
        }
        skipRest();
      }
    };

    const interval = setInterval(checkExpiry, 250);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkExpiry();
      }
    });

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [restEndsAt, skipRest]);

  if (!rest) {
    return null;
  }

  const remainingMs = Math.max(0, rest.endsAt - now);
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const totalMs = Math.max(1000, rest.totalSeconds * 1000);
  const progress = Math.min(1, Math.max(0, remainingMs / totalMs));

  const handleSkip = () => {
    const idToCancel = scheduledIdRef.current ?? rest.notificationId;
    scheduledIdRef.current = null;
    void cancelRestNotification(idToCancel);
    skipRest();
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceVariant,
          borderColor: colors.border,
          marginBottom: bottomSpace,
        },
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.row}>
        <View style={styles.timerInfo}>
          <Text style={[styles.timerLabel, { color: colors.textSecondary }]}>
            Descanso · {formatRestClock(rest.totalSeconds)}
          </Text>
          <Text style={[styles.timerValue, { color: colors.text }]}>
            {formatRestClock(remainingSeconds)}
          </Text>
        </View>
        <Pressable
          onPress={() => adjustRest(15)}
          accessibilityRole="button"
          accessibilityLabel="Añadir 15 segundos"
          style={({ pressed }) => [
            styles.adjustButton,
            { backgroundColor: colors.surfaceStrong, transform: [{ scale: pressed ? 0.95 : 1 }] },
          ]}
        >
          <Text style={[styles.adjustText, { color: colors.text }]}>+15 s</Text>
        </Pressable>
        <Pressable
          onPress={handleSkip}
          accessibilityRole="button"
          accessibilityLabel="Saltar descanso"
          style={({ pressed }) => [
            styles.skipButton,
            { backgroundColor: colors.primary, transform: [{ scale: pressed ? 0.95 : 1 }] },
          ]}
        >
          <Text style={[styles.skipText, { color: colors.primaryText }]}>Saltar</Text>
        </Pressable>
      </View>
      <View style={[styles.progressTrack, { backgroundColor: colors.surfaceStrong }]}>
        <View
          style={[
            styles.progressFill,
            { backgroundColor: colors.primary, width: `${Math.round(progress * 100)}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 12,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 18,
    paddingRight: 10,
    paddingVertical: 10,
  },
  timerInfo: {
    flex: 1,
  },
  timerLabel: {
    ...font('500'),
    fontSize: 13,
  },
  timerValue: {
    ...font('600'),
    fontSize: 26,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  adjustButton: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustText: {
    ...font('600'),
    fontSize: 15,
  },
  skipButton: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    ...font('600'),
    fontSize: 15,
  },
  progressTrack: {
    height: 4,
  },
  progressFill: {
    height: '100%',
  },
});
