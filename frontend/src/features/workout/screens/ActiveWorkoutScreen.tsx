import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Button,
  ConfirmDialog,
  EmptyState,
  Screen,
  useToast,
} from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';
import { VisibilityToggle } from '@/features/community';
import { ExercisePicker, type ExerciseSummary } from '@/features/exercises';

import { ExerciseBlock } from '../components/ExerciseBlock';
import { FinishWorkoutDialog } from '../components/FinishWorkoutDialog';
import { RestTimerBar } from '../components/RestTimerBar';
import { cancelRestNotification } from '../restNotifications';
import { useCurrentMuscleGroupId, useWorkoutStore } from '../store';
import type { FinishWorkoutResponse } from '../types';
import { formatElapsedTime } from '../utils';
import { WorkoutSummaryScreen } from './WorkoutSummaryScreen';

type ActiveWorkoutNavProp = NativeStackNavigationProp<RootStackParamList, 'ActiveWorkout'>;

function computeElapsedSeconds(startedAt: string | null): number {
  if (!startedAt) return 0;
  const startedMs = new Date(startedAt).getTime();
  if (!Number.isFinite(startedMs)) return 0;
  return Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
}

export function ActiveWorkoutScreen(): React.JSX.Element {
  const navigation = useNavigation<ActiveWorkoutNavProp>();
  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const workoutId = useWorkoutStore((state) => state.workoutId);
  const routineName = useWorkoutStore((state) => state.routineName);
  const startedAt = useWorkoutStore((state) => state.startedAt);
  const exercises = useWorkoutStore((state) => state.exercises);
  const sharedPartner = useWorkoutStore((state) => state.sharedPartner);
  const rest = useWorkoutStore((state) => state.rest);

  const addExercises = useWorkoutStore((state) => state.addExercises);
  const removeExercise = useWorkoutStore((state) => state.removeExercise);
  const addSet = useWorkoutStore((state) => state.addSet);
  const removeSet = useWorkoutStore((state) => state.removeSet);
  const updateSet = useWorkoutStore((state) => state.updateSet);
  const toggleSetCompleted = useWorkoutStore((state) => state.toggleSetCompleted);
  const finishWorkout = useWorkoutStore((state) => state.finishWorkout);
  const discardWorkout = useWorkoutStore((state) => state.discardWorkout);

  const currentMuscleGroupId = useCurrentMuscleGroupId();

  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    computeElapsedSeconds(startedAt),
  );
  const [pickerVisible, setPickerVisible] = useState(false);
  const [finishDialogVisible, setFinishDialogVisible] = useState(false);
  const [discardDialogVisible, setDiscardDialogVisible] = useState(false);
  const [submittingFinish, setSubmittingFinish] = useState(false);
  const [submittingDiscard, setSubmittingDiscard] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<{
    summary: FinishWorkoutResponse;
    routineName: string | null;
  } | null>(null);

  useEffect(() => {
    if (!startedAt) {
      setElapsedSeconds(0);
      return;
    }

    const updateTimer = () => {
      setElapsedSeconds(computeElapsedSeconds(startedAt));
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        updateTimer();
      }
    });

    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [startedAt]);

  const { completedSetsCount, incompleteSetsCount } = useMemo(() => {
    let completed = 0;
    let incomplete = 0;
    for (const ex of exercises) {
      for (const set of ex.sets) {
        if (set.completed) {
          completed += 1;
        } else {
          incomplete += 1;
        }
      }
    }
    return { completedSetsCount: completed, incompleteSetsCount: incomplete };
  }, [exercises]);

  const alreadySelectedIds = useMemo(
    () => exercises.map((ex) => ex.exercise.id),
    [exercises],
  );

  if (completedSummary) {
    return (
      <WorkoutSummaryScreen
        summary={completedSummary.summary}
        routineName={completedSummary.routineName}
        onViewHistory={() => {
          navigation.navigate('MainTabs', { screen: 'History' });
        }}
        onDone={() => {
          navigation.navigate('MainTabs', { screen: 'Routines' });
        }}
      />
    );
  }

  if (!workoutId) {
    return (
      <Screen>
        <EmptyState
          icon="barbell-outline"
          title="Sin entrenamiento activo"
          message="Inicia una rutina o un entrenamiento libre desde la pestaña Rutinas."
          actionLabel="Volver"
          onAction={() => navigation.goBack()}
        />
      </Screen>
    );
  }

  const handleAddExercises = (selected: ExerciseSummary[]) => {
    setPickerVisible(false);
    void addExercises(selected);
  };

  const handleConfirmFinish = async () => {
    if (submittingFinish) return;
    setSubmittingFinish(true);
    const sessionRoutineName = routineName;
    const pendingNotificationId = rest?.notificationId;

    try {
      const result = await finishWorkout();
      if (result.ok) {
        await cancelRestNotification(pendingNotificationId);
        setFinishDialogVisible(false);
        setCompletedSummary({
          summary: result.summary,
          routineName: sessionRoutineName,
        });
        return;
      }

      if (result.reason === 'offline') {
        await cancelRestNotification(pendingNotificationId);
        setFinishDialogVisible(false);
        showToast({ message: result.message, type: 'info', duration: 4000 });
        navigation.navigate('MainTabs', { screen: 'Routines' });
        return;
      }

      if (result.reason === 'empty') {
        showToast({ message: result.message, type: 'error' });
        return;
      }

      showToast({ message: result.message, type: 'error' });
    } finally {
      setSubmittingFinish(false);
    }
  };

  const handleConfirmDiscard = async () => {
    if (submittingDiscard) return;
    setSubmittingDiscard(true);
    const pendingNotificationId = rest?.notificationId;
    try {
      await cancelRestNotification(pendingNotificationId);
      await discardWorkout();
      setDiscardDialogVisible(false);
      showToast({ message: 'Entrenamiento descartado', type: 'info' });
      navigation.navigate('MainTabs', { screen: 'Routines' });
    } finally {
      setSubmittingDiscard(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
            },
          ]}
        >
          <View style={styles.headerTopRow}>
            <Pressable
              onPress={() => navigation.goBack()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Minimizar entrenamiento"
              style={({ pressed }) => [
                styles.minimizeButton,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderRadius: borderRadius.full,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Ionicons name="chevron-down" size={20} color={colors.text} />
            </Pressable>

            <View style={styles.headerTitleGroup}>
              <Text style={[styles.routineTitle, { color: colors.text }]} numberOfLines={1}>
                {routineName ?? 'Entrenamiento libre'}
              </Text>
              <Text style={[styles.elapsedClock, { color: colors.primary }]}>
                {formatElapsedTime(elapsedSeconds)}
              </Text>
            </View>

            <VisibilityToggle
              workoutActive={workoutId !== null}
              muscleGroupId={currentMuscleGroupId}
            />
          </View>

          {sharedPartner ? (
            <View
              style={[
                styles.sharedBanner,
                {
                  backgroundColor: colors.chipBackground,
                  borderRadius: borderRadius.sm,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.xs,
                  marginTop: spacing.xs,
                },
              ]}
            >
              <Ionicons name="people" size={14} color={colors.chipText} />
              <Text style={[styles.sharedBannerText, { color: colors.chipText }]}>
                Compartido con @{sharedPartner.username}
              </Text>
            </View>
          ) : null}
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { padding: spacing.md, gap: spacing.md },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {exercises.length === 0 ? (
            <EmptyState
              icon="barbell-outline"
              title="Empieza añadiendo un ejercicio"
              message="Puedes añadir ejercicios en cualquier momento del entrenamiento."
            />
          ) : (
            exercises.map((entry) => (
              <ExerciseBlock
                key={entry.localId}
                entry={entry}
                onAddSet={() => addSet(entry.localId)}
                onRemoveSet={(setLocalId) => removeSet(entry.localId, setLocalId)}
                onUpdateSet={(setLocalId, patch) =>
                  updateSet(entry.localId, setLocalId, patch)
                }
                onToggleSetComplete={(setLocalId) =>
                  toggleSetCompleted(entry.localId, setLocalId)
                }
                onRemoveExercise={() => removeExercise(entry.localId)}
              />
            ))
          )}

          <Button
            title="+ Añadir ejercicio"
            variant="secondary"
            onPress={() => setPickerVisible(true)}
          />

          <View style={[styles.footerActions, { gap: spacing.sm }]}>
            <Button
              title="Finalizar"
              variant="primary"
              onPress={() => setFinishDialogVisible(true)}
            />
            <Button
              title="Descartar"
              variant="danger"
              onPress={() => setDiscardDialogVisible(true)}
            />
          </View>
        </ScrollView>

        <RestTimerBar />
      </KeyboardAvoidingView>

      <ExercisePicker
        visible={pickerVisible}
        multiple
        alreadySelectedIds={alreadySelectedIds}
        onConfirm={handleAddExercises}
        onCancel={() => setPickerVisible(false)}
      />

      <FinishWorkoutDialog
        visible={finishDialogVisible}
        durationSeconds={elapsedSeconds}
        completedSetsCount={completedSetsCount}
        incompleteSetsCount={incompleteSetsCount}
        loading={submittingFinish}
        onConfirm={handleConfirmFinish}
        onDiscard={() => {
          setFinishDialogVisible(false);
          setDiscardDialogVisible(true);
        }}
        onCancel={() => setFinishDialogVisible(false)}
      />

      <ConfirmDialog
        visible={discardDialogVisible}
        title="Descartar entrenamiento"
        message="Se perderán todos los datos de esta sesión"
        confirmText="Descartar"
        cancelText="Cancelar"
        variant="danger"
        loading={submittingDiscard}
        onConfirm={handleConfirmDiscard}
        onCancel={() => setDiscardDialogVisible(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  header: {
    borderBottomWidth: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  minimizeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleGroup: {
    flex: 1,
    gap: 2,
  },
  routineTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  elapsedClock: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sharedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sharedBannerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  scrollContent: {
    paddingBottom: 32,
  },
  footerActions: {
    marginTop: 8,
  },
});
