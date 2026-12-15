import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  ProgressBar,
  Screen,
  useToast,
} from '@/core/components';
import { useBottomSpace } from '@/core/hooks';
import { formatNumber } from '@/core/format';
import { haptics } from '@/core/haptics';
import type { RootStackParamList } from '@/core/navigation/types';
import { useSettings } from '@/core/settings';
import { font, useTheme } from '@/core/theme';
import {
  InviteFriendButton,
  PartnerCard,
  PendingInviteCard,
  VisibilityToggle,
} from '@/features/community';
import { ExercisePicker, type ExerciseSummary } from '@/features/exercises';

import { type EditingCell, ExerciseBlock } from '../components/ExerciseBlock';
import { FinishWorkoutDialog } from '../components/FinishWorkoutDialog';
import { Keypad, type KeypadField } from '../components/Keypad';
import { RestTimerBar } from '../components/RestTimerBar';
import { cancelAllRestNotifications } from '../restNotifications';
import { completeErrorMessage, useWorkoutStore } from '../store';
import type { FinishWorkoutResponse } from '../types';
import {
  computeElapsedSeconds,
  formatElapsedTime,
  platesLabel,
  setLabel,
  workingNumber,
} from '../utils';
import { WorkoutSummaryScreen } from './WorkoutSummaryScreen';

type ActiveWorkoutNavProp = NativeStackNavigationProp<RootStackParamList, 'ActiveWorkout'>;

const MAX_WEIGHT = 9999.99;
const MAX_REPS = 999;

function valueToDraft(value: number | null, field: KeypadField): string {
  if (value === null) return '';
  return field === 'weight' ? formatNumber(value, 2).replace(/\./g, '') : String(value);
}

function draftToValue(text: string, field: KeypadField): number | null {
  if (!text || text === ',') return null;
  if (field === 'weight') {
    const parsed = Number.parseFloat(text.replace(',', '.'));
    if (!Number.isFinite(parsed)) return null;
    return Math.min(MAX_WEIGHT, Math.max(0, Math.round(parsed * 100) / 100));
  }
  const parsed = Number.parseInt(text, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.min(MAX_REPS, Math.max(0, parsed));
}

export function ActiveWorkoutScreen(): React.JSX.Element {
  const navigation = useNavigation<ActiveWorkoutNavProp>();
  const { colors } = useTheme();
  const weightIncrement = useSettings((state) => state.weightIncrement);
  const bottomSpace = useBottomSpace();
  const { showToast } = useToast();

  const workoutId = useWorkoutStore((state) => state.workoutId);
  const routineName = useWorkoutStore((state) => state.routineName);
  const startedAt = useWorkoutStore((state) => state.startedAt);
  const exercises = useWorkoutStore((state) => state.exercises);
  const sharedPartner = useWorkoutStore((state) => state.sharedPartner);

  const addExercises = useWorkoutStore((state) => state.addExercises);
  const removeExercise = useWorkoutStore((state) => state.removeExercise);
  const addSet = useWorkoutStore((state) => state.addSet);
  const removeSet = useWorkoutStore((state) => state.removeSet);
  const updateSet = useWorkoutStore((state) => state.updateSet);
  const toggleSetCompleted = useWorkoutStore((state) => state.toggleSetCompleted);
  const addDropSet = useWorkoutStore((state) => state.addDropSet);
  const setDropSet = useWorkoutStore((state) => state.setDropSet);
  const finishWorkout = useWorkoutStore((state) => state.finishWorkout);
  const discardWorkout = useWorkoutStore((state) => state.discardWorkout);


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
    totalSets: number;
    partnerName: string | null;
  } | null>(null);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [draft, setDraft] = useState('');
  const freshRef = useRef(true);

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

  const findSet = useCallback(
    (cell: EditingCell | null) => {
      if (!cell) return null;
      const exercise = exercises.find((ex) => ex.localId === cell.exerciseLocalId);
      const setIndex = exercise?.sets.findIndex((st) => st.localId === cell.setLocalId) ?? -1;
      if (!exercise || setIndex < 0) return null;
      return { exercise, set: exercise.sets[setIndex], index: setIndex };
    },
    [exercises],
  );

  const commitDraft = useCallback(() => {
    if (!editing) return;
    const value = draftToValue(draft, editing.field);
    updateSet(
      editing.exerciseLocalId,
      editing.setLocalId,
      editing.field === 'weight' ? { weightKg: value } : { reps: value },
    );
  }, [draft, editing, updateSet]);

  const openCell = useCallback(
    (cell: EditingCell) => {
      if (editing) commitDraft();
      const found = findSet(cell);
      if (!found) return;
      const current = cell.field === 'weight' ? found.set.weightKg : found.set.reps;
      freshRef.current = true;
      setDraft(valueToDraft(current, cell.field));
      setEditing(cell);
    },
    [commitDraft, editing, findSet],
  );

  const closeKeypad = useCallback(() => {
    commitDraft();
    setEditing(null);
  }, [commitDraft]);

  useEffect(() => {
    if (editing && !findSet(editing)) {
      setEditing(null);
    }
  }, [editing, findSet]);

  const handleDigit = (digit: string) => {
    if (!editing) return;
    setDraft((prev) => {
      const base = freshRef.current ? '' : prev;
      freshRef.current = false;
      const next = base === '0' ? digit : base + digit;
      if (editing.field === 'reps') {
        return next.length > 3 ? prev : next;
      }
      const [integer, decimals] = next.split(',');
      if (integer.length > 4 || (decimals !== undefined && decimals.length > 2)) return prev;
      return next;
    });
  };

  const handleComma = () => {
    if (!editing || editing.field !== 'weight') return;
    setDraft((prev) => {
      const base = freshRef.current ? '' : prev;
      freshRef.current = false;
      if (base.includes(',')) return base;
      return `${base || '0'},`;
    });
  };

  const handleBackspace = () => {
    freshRef.current = false;
    setDraft((prev) => prev.slice(0, -1));
  };

  const handleStep = (delta: number) => {
    if (!editing) return;
    const found = findSet(editing);
    const number = found ? workingNumber(found.exercise.sets, found.index) : null;
    const previous = found && number !== null ? found.exercise.previous[number - 1] : undefined;
    const earlier = found
      ? found.exercise.sets
          .slice(0, found.index)
          .reverse()
          .find((s) => (editing.field === 'weight' ? s.weightKg : s.reps) !== null)
      : undefined;
    const fallback =
      editing.field === 'weight'
        ? (earlier?.weightKg ?? previous?.weightKg ?? 0)
        : (earlier?.reps ?? previous?.reps ?? 0);
    const current = draftToValue(draft, editing.field) ?? fallback;
    const next = Math.max(0, Math.round((current + delta) * 100) / 100);
    haptics.selection();
    freshRef.current = true;
    setDraft(valueToDraft(next, editing.field));
  };

  const handleNext = () => {
    if (!editing) return;
    commitDraft();
    if (editing.field === 'weight') {
      const found = findSet(editing);
      const reps = found?.set.reps ?? null;
      freshRef.current = true;
      setDraft(valueToDraft(reps, 'reps'));
      setEditing({ ...editing, field: 'reps' });
      return;
    }
    const found = findSet(editing);
    setEditing(null);
    if (found && !found.set.completed) {
      const message = completeErrorMessage(
        toggleSetCompleted(editing.exerciseLocalId, editing.setLocalId),
      );
      if (message) showToast({ message, type: 'error' });
    }
  };

  const editingContext = findSet(editing);
  const keypadNumber = editingContext
    ? workingNumber(editingContext.exercise.sets, editingContext.index)
    : null;
  const keypadPrevious =
    editingContext && keypadNumber !== null
      ? editingContext.exercise.previous[keypadNumber - 1]
      : undefined;

  if (completedSummary) {
    return (
      <WorkoutSummaryScreen
        summary={completedSummary.summary}
        routineName={completedSummary.routineName}
        totalSets={completedSummary.totalSets}
        partnerName={completedSummary.partnerName}
        onViewHistory={() => navigation.navigate('MainTabs', { screen: 'History' })}
        onDone={() => navigation.navigate('MainTabs', { screen: 'Home' })}
      />
    );
  }

  if (!workoutId) {
    return (
      <Screen>
        <EmptyState
          icon="barbell-outline"
          title="Sin entrenamiento activo"
          message="Empieza una rutina o un entreno libre desde Inicio."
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
    if (editing) closeKeypad();
    setSubmittingFinish(true);
    const sessionRoutineName = routineName;
    const partnerName = sharedPartner?.username ?? null;
    const totalSets = completedSetsCount + incompleteSetsCount;
    try {
      const result = await finishWorkout();
      if (result.ok) {
        haptics.success();
        await cancelAllRestNotifications();
        setFinishDialogVisible(false);
        setCompletedSummary({
          summary: result.summary,
          routineName: sessionRoutineName,
          totalSets,
          partnerName,
        });
        return;
      }
      if (result.reason === 'offline') {
        await cancelAllRestNotifications();
        setFinishDialogVisible(false);
        showToast({ message: result.message, type: 'info', duration: 4000 });
        navigation.navigate('MainTabs', { screen: 'Home' });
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
    try {
      await cancelAllRestNotifications();
      await discardWorkout();
      setDiscardDialogVisible(false);
      showToast({ message: 'Entrenamiento descartado', type: 'info' });
      navigation.navigate('MainTabs', { screen: 'Home' });
    } finally {
      setSubmittingDiscard(false);
    }
  };

  const totalSets = completedSetsCount + incompleteSetsCount;
  const elapsedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));

  return (
    <Screen>
      <View style={styles.header}>
        <IconButton
          icon="chevron-down"
          onPress={() => {
            if (editing) closeKeypad();
            navigation.goBack();
          }}
          accessibilityLabel="Minimizar entrenamiento"
        />
        <View style={styles.headerCenter}>
          <Text style={[styles.routineName, { color: colors.textMuted }]} numberOfLines={1}>
            {routineName ?? 'Entreno libre'}
          </Text>
          <Text style={[styles.clock, { color: colors.text }]} accessibilityLabel="Tiempo de entreno">
            {formatElapsedTime(elapsedSeconds)}
          </Text>
        </View>
        <Pressable
          onPress={() => setFinishDialogVisible(true)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.finishButton,
            { backgroundColor: colors.surfaceVariant, transform: [{ scale: pressed ? 0.96 : 1 }] },
          ]}
        >
          <Text style={[styles.finishLabel, { color: colors.text }]}>Terminar</Text>
        </Pressable>
      </View>
      <ProgressBar
        progress={totalSets > 0 ? completedSetsCount / totalSets : 0}
        style={styles.progress}
      />
      <View style={styles.socialRow}>
        <VisibilityToggle />
        <InviteFriendButton routineName={routineName} />
      </View>
      <PendingInviteCard />
      <PartnerCard />

      <ScrollView
        alwaysBounceVertical={false}
        style={styles.flex}
        contentContainerStyle={[styles.scroll, { paddingBottom: editing ? 380 : bottomSpace + 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        {exercises.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="barbell-outline"
              title="Entreno libre"
              message="Añade el primer ejercicio y empieza a registrar series."
            />
          </View>
        ) : (
          exercises.map((entry) => (
            <ExerciseBlock
              key={entry.localId}
              entry={entry}
              editing={editing?.exerciseLocalId === entry.localId ? editing : null}
              draftText={draft}
              onSelectCell={(setLocalId, field) =>
                openCell({ exerciseLocalId: entry.localId, setLocalId, field })
              }
              onAddSet={() => addSet(entry.localId)}
              onRemoveSet={(setLocalId) => removeSet(entry.localId, setLocalId)}
              onAddDropSet={(afterSetLocalId) => addDropSet(entry.localId, afterSetLocalId)}
              onSetDropSet={(setLocalId, isDrop) => setDropSet(entry.localId, setLocalId, isDrop)}
              onToggleSetComplete={(setLocalId) => {
                if (editing?.setLocalId === setLocalId) closeKeypad();
                return toggleSetCompleted(entry.localId, setLocalId);
              }}
              onRemoveExercise={() => removeExercise(entry.localId)}
              weightStep={weightIncrement}
              onApplyWeight={(weightKg) => {
                const first = entry.sets.find((s) => !s.completed);
                if (first) updateSet(entry.localId, first.localId, { weightKg });
              }}
              onInvalidComplete={(result) => {
                const message = completeErrorMessage(result);
                if (message) showToast({ message, type: 'error' });
              }}
            />
          ))
        )}

        <View style={styles.footerActions}>
          <Button
            title="Añadir ejercicio"
            variant="outline"
            onPress={() => setPickerVisible(true)}
          />
          <Button title="Terminar entrenamiento" onPress={() => setFinishDialogVisible(true)} />
          <Button
            title="Descartar entrenamiento"
            variant="dangerGhost"
            size="md"
            onPress={() => setDiscardDialogVisible(true)}
          />
        </View>
      </ScrollView>

      {editing && editingContext ? (
        <Keypad
          field={editing.field}
          setLabel={setLabel(editingContext.exercise.sets, editingContext.index)}
          previousLabel={
            keypadPrevious
              ? `${formatNumber(keypadPrevious.weightKg, 2)} × ${keypadPrevious.reps}`
              : null
          }
          platesLabel={
            editingContext.exercise.exercise.equipment === 'barra'
              ? platesLabel(draftToValue(draft, 'weight'))
              : null
          }
          step={editing.field === 'weight' ? weightIncrement : 1}
          onDigit={handleDigit}
          onComma={handleComma}
          onBackspace={handleBackspace}
          onStep={handleStep}
          onNext={handleNext}
          onClose={closeKeypad}
        />
      ) : (
        <RestTimerBar />
      )}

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
        title="¿Descartar entrenamiento?"
        message={`Perderás ${
          completedSetsCount === 1 ? 'la serie registrada' : `las ${completedSetsCount} series registradas`
        } en esta sesión (${elapsedMinutes} min). Esta acción no se puede deshacer.`}
        confirmText="Descartar"
        cancelText="Seguir entrenando"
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
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 12,
    gap: 4,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  routineName: {
    ...font('500'),
    fontSize: 13,
  },
  clock: {
    ...font('600'),
    fontSize: 24,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  finishButton: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishLabel: {
    ...font('600'),
    fontSize: 15,
  },
  progress: {
    marginHorizontal: 20,
    marginTop: 4,
  },
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  scroll: {
    paddingTop: 8,
  },
  emptyWrap: {
    minHeight: 280,
  },
  footerActions: {
    paddingHorizontal: 16,
    gap: 12,
    marginTop: 4,
  },
});
