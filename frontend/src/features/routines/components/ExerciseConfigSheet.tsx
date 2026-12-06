import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/core/components';
import { useTheme } from '@/core/theme';

import { formatRestSeconds } from '../utils';

export type ExerciseConfigValues = {
  sets: number;
  reps: number;
  rest_seconds: number;
};

export type ExerciseConfigSheetProps = {
  visible: boolean;
  exerciseName: string;
  initialValues: ExerciseConfigValues;
  onConfirm: (values: ExerciseConfigValues) => void;
  onCancel: () => void;
};

const MIN_SETS = 1;
const MAX_SETS = 20;
const MIN_REPS = 1;
const MAX_REPS = 100;
const MIN_REST = 0;
const MAX_REST = 900;
const REST_STEP = 15;

export function ExerciseConfigSheet({
  visible,
  exerciseName,
  initialValues,
  onConfirm,
  onCancel,
}: ExerciseConfigSheetProps): React.JSX.Element {
  const { colors, spacing, borderRadius } = useTheme();

  const [sets, setSets] = useState(initialValues.sets);
  const [reps, setReps] = useState(initialValues.reps);
  const [restSeconds, setRestSeconds] = useState(initialValues.rest_seconds);

  useEffect(() => {
    if (!visible) return;
    setSets(Math.min(MAX_SETS, Math.max(MIN_SETS, initialValues.sets)));
    setReps(Math.min(MAX_REPS, Math.max(MIN_REPS, initialValues.reps)));
    const snappedRest = Math.round(initialValues.rest_seconds / REST_STEP) * REST_STEP;
    setRestSeconds(Math.min(MAX_REST, Math.max(MIN_REST, snappedRest)));
  }, [visible, initialValues]);

  const handleConfirm = () => {
    onConfirm({
      sets,
      reps,
      rest_seconds: restSeconds,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: borderRadius.lg,
              borderTopRightRadius: borderRadius.lg,
              padding: spacing.lg,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {exerciseName}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Configura las series, repeticiones y tiempo de descanso
          </Text>

          <View style={[styles.controlsContainer, { gap: spacing.md, marginVertical: spacing.lg }]}>
            <StepperRow
              label="Series"
              displayValue={String(sets)}
              canDecrement={sets > MIN_SETS}
              canIncrement={sets < MAX_SETS}
              onDecrement={() => setSets((v) => Math.max(MIN_SETS, v - 1))}
              onIncrement={() => setSets((v) => Math.min(MAX_SETS, v + 1))}
            />

            <StepperRow
              label="Repeticiones"
              displayValue={String(reps)}
              canDecrement={reps > MIN_REPS}
              canIncrement={reps < MAX_REPS}
              onDecrement={() => setReps((v) => Math.max(MIN_REPS, v - 1))}
              onIncrement={() => setReps((v) => Math.min(MAX_REPS, v + 1))}
            />

            <StepperRow
              label="Descanso"
              displayValue={formatRestSeconds(restSeconds)}
              canDecrement={restSeconds > MIN_REST}
              canIncrement={restSeconds < MAX_REST}
              onDecrement={() => setRestSeconds((v) => Math.max(MIN_REST, v - REST_STEP))}
              onIncrement={() => setRestSeconds((v) => Math.min(MAX_REST, v + REST_STEP))}
            />
          </View>

          <View style={[styles.actions, { gap: spacing.sm }]}>
            <View style={styles.actionItem}>
              <Button title="Cancelar" variant="secondary" onPress={onCancel} />
            </View>
            <View style={styles.actionItem}>
              <Button title="Aceptar" onPress={handleConfirm} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

type StepperRowProps = {
  label: string;
  displayValue: string;
  canDecrement: boolean;
  canIncrement: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
};

function StepperRow({
  label,
  displayValue,
  canDecrement,
  canIncrement,
  onDecrement,
  onIncrement,
}: StepperRowProps): React.JSX.Element {
  const { colors, borderRadius, spacing } = useTheme();

  return (
    <View
      style={[
        styles.stepperRow,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        },
      ]}
    >
      <Text style={[styles.stepperLabel, { color: colors.text }]}>{label}</Text>
      <View style={styles.stepperControls}>
        <Pressable
          onPress={onDecrement}
          disabled={!canDecrement}
          style={({ pressed }) => [
            styles.stepperButton,
            {
              backgroundColor: colors.surfaceVariant,
              borderRadius: borderRadius.sm,
              opacity: !canDecrement ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}
          accessibilityLabel={`Reducir ${label.toLowerCase()}`}
        >
          <Ionicons name="remove" size={20} color={colors.text} />
        </Pressable>

        <Text style={[styles.stepperValue, { color: colors.text }]}>{displayValue}</Text>

        <Pressable
          onPress={onIncrement}
          disabled={!canIncrement}
          style={({ pressed }) => [
            styles.stepperButton,
            {
              backgroundColor: colors.surfaceVariant,
              borderRadius: borderRadius.sm,
              opacity: !canIncrement ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}
          accessibilityLabel={`Aumentar ${label.toLowerCase()}`}
        >
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    paddingBottom: 28,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
  },
  controlsContainer: {},
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  stepperLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepperButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: {
    minWidth: 54,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
  },
  actionItem: {
    flex: 1,
  },
});

