import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';

import {
  cancelRestNotification,
  scheduleRestEndNotification,
  triggerRestCompletedHaptic,
} from '../restNotifications';
import { useWorkoutStore } from '../store';
import { formatRestClock } from '../utils';

export function RestTimerBar(): React.JSX.Element | null {
  const { colors, spacing, borderRadius } = useTheme();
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
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: spacing.sm,
        },
      ]}
    >
      <View style={[styles.progressTrack, { backgroundColor: colors.surfaceVariant }]}>
        <View
          style={[
            styles.progressFill,
            {
              backgroundColor: colors.primary,
              width: `${Math.round(progress * 100)}%`,
            },
          ]}
        />
      </View>

      <View style={styles.controlsRow}>
        <View style={styles.timerInfo}>
          <Ionicons name="timer-outline" size={18} color={colors.primary} />
          <Text style={[styles.timerLabel, { color: colors.textSecondary }]}>Descanso</Text>
          <Text style={[styles.timerValue, { color: colors.text }]}>
            {formatRestClock(remainingSeconds)}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => adjustRest(-15)}
            style={({ pressed }) => [
              styles.adjustButton,
              {
                backgroundColor: colors.surfaceVariant,
                borderRadius: borderRadius.sm,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.adjustText, { color: colors.text }]}>−15 s</Text>
          </Pressable>

          <Pressable
            onPress={() => adjustRest(15)}
            style={({ pressed }) => [
              styles.adjustButton,
              {
                backgroundColor: colors.surfaceVariant,
                borderRadius: borderRadius.sm,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.adjustText, { color: colors.text }]}>+15 s</Text>
          </Pressable>

          <Pressable
            onPress={handleSkip}
            style={({ pressed }) => [
              styles.skipButton,
              {
                backgroundColor: colors.primary,
                borderRadius: borderRadius.sm,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.skipText, { color: colors.primaryText }]}>Saltar</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
  },
  progressTrack: {
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  timerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  timerValue: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  adjustButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  adjustText: {
    fontSize: 13,
    fontWeight: '600',
  },
  skipButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
