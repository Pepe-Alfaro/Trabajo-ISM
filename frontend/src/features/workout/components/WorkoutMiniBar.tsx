import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog, useToast } from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { registerWorkoutNavigator, useActiveWorkout, useWorkoutStore } from '../store';
import { computeElapsedSeconds, formatElapsedTime } from '../utils';
import { useWorkoutRecovery } from '../workoutSync';

type MiniBarNavProp = NativeStackNavigationProp<RootStackParamList>;

export function WorkoutMiniBar(): React.JSX.Element | null {
  const navigation = useNavigation<MiniBarNavProp>();
  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  useWorkoutRecovery();

  const { hasActive, startedAt } = useActiveWorkout();
  const routineName = useWorkoutStore((state) => state.routineName);
  const conflictPrompt = useWorkoutStore((state) => state.conflictPrompt);
  const remoteActiveConflictId = useWorkoutStore(
    (state) => state.remoteActiveConflictId,
  );
  const resolveConflictContinue = useWorkoutStore(
    (state) => state.resolveConflictContinue,
  );
  const resolveConflictDiscardAndStart = useWorkoutStore(
    (state) => state.resolveConflictDiscardAndStart,
  );
  const discardRemoteActiveWorkout = useWorkoutStore(
    (state) => state.discardRemoteActiveWorkout,
  );
  const dismissRemoteActiveConflict = useWorkoutStore(
    (state) => state.dismissRemoteActiveConflict,
  );

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    computeElapsedSeconds(startedAt),
  );
  const [discardingConflict, setDiscardingConflict] = useState(false);
  const [discardingRemote, setDiscardingRemote] = useState(false);

  useEffect(() => {
    registerWorkoutNavigator(() => {
      navigation.navigate('ActiveWorkout');
    });
    return () => {
      registerWorkoutNavigator(null);
    };
  }, [navigation]);

  useEffect(() => {
    if (!hasActive || !startedAt) {
      setElapsedSeconds(0);
      return;
    }

    const update = () => {
      setElapsedSeconds(computeElapsedSeconds(startedAt));
    };

    update();
    const interval = setInterval(update, 1000);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        update();
      }
    });

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [hasActive, startedAt]);

  const handleDiscardAndStart = async () => {
    if (discardingConflict) return;
    setDiscardingConflict(true);
    try {
      await resolveConflictDiscardAndStart();
    } catch {
      showToast({
        message: 'No se pudo iniciar el nuevo entrenamiento',
        type: 'error',
      });
    } finally {
      setDiscardingConflict(false);
    }
  };

  const handleDiscardRemote = async () => {
    if (discardingRemote) return;
    setDiscardingRemote(true);
    try {
      await discardRemoteActiveWorkout();
      showToast({ message: 'Entrenamiento remoto descartado', type: 'info' });
    } catch {
      showToast({
        message: 'No se pudo descartar el entrenamiento remoto',
        type: 'error',
      });
    } finally {
      setDiscardingRemote(false);
    }
  };

  if (!hasActive && !conflictPrompt && !remoteActiveConflictId) {
    return null;
  }

  return (
    <>
      {hasActive ? (
        <Pressable
          onPress={() => navigation.navigate('ActiveWorkout')}
          accessibilityRole="button"
          accessibilityLabel="Volver al entrenamiento activo"
          style={({ pressed }) => [
            styles.bar,
            {
              backgroundColor: colors.primary,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={styles.leftContent}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: colors.primaryText,
                  borderRadius: borderRadius.full,
                },
              ]}
            />
            <View style={styles.textGroup}>
              <Text style={[styles.title, { color: colors.primaryText }]} numberOfLines={1}>
                Entrenando · {formatElapsedTime(elapsedSeconds)}
              </Text>
              {routineName ? (
                <Text
                  style={[styles.subtitle, { color: colors.primaryText }]}
                  numberOfLines={1}
                >
                  {routineName}
                </Text>
              ) : null}
            </View>
          </View>

          <Ionicons name="chevron-up" size={20} color={colors.primaryText} />
        </Pressable>
      ) : null}

      {conflictPrompt ? (
        <ConfirmDialog
          visible
          title="Entrenamiento en curso"
          message="Ya tienes un entrenamiento activo. ¿Quieres continuar el actual o descartarlo para empezar este?"
          confirmText="Descartarlo y empezar este"
          cancelText="Continuar el actual"
          variant="danger"
          loading={discardingConflict}
          onConfirm={handleDiscardAndStart}
          onCancel={() => {
            if (!discardingConflict) {
              resolveConflictContinue();
            }
          }}
        />
      ) : null}

      {remoteActiveConflictId ? (
        <ConfirmDialog
          visible
          title="Entrenamiento en otro dispositivo"
          message="Tenías un entrenamiento empezado en otro dispositivo. ¿Descartarlo?"
          confirmText="Descartar"
          cancelText="Cancelar"
          variant="danger"
          loading={discardingRemote}
          onConfirm={handleDiscardRemote}
          onCancel={() => {
            if (!discardingRemote) {
              dismissRemoteActiveConflict();
            }
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  leftContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
  },
  textGroup: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  subtitle: {
    fontSize: 12,
    opacity: 0.85,
  },
});
