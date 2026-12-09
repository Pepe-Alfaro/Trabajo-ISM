import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/core/components';
import { font, useTheme } from '@/core/theme';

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
  onMoveUp?: () => void;
  onMoveDown?: () => void;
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
  onMoveUp,
  onMoveDown,
}: ExerciseConfigSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onCancel}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 16) + 12 },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {exerciseName}
          </Text>

          <View style={styles.controls}>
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

          {onMoveUp || onMoveDown ? (
            <View style={styles.moveRow}>
              <Button
                title="Subir"
                variant="secondary"
                size="md"
                disabled={!onMoveUp}
                onPress={() => onMoveUp?.()}
                icon={<Ionicons name="arrow-up" size={18} color={colors.text} />}
                style={styles.flex}
              />
              <Button
                title="Bajar"
                variant="secondary"
                size="md"
                disabled={!onMoveDown}
                onPress={() => onMoveDown?.()}
                icon={<Ionicons name="arrow-down" size={18} color={colors.text} />}
                style={styles.flex}
              />
            </View>
          ) : null}

          <Button
            title="Aplicar"
            onPress={() => onConfirm({ sets, reps, rest_seconds: restSeconds })}
          />
        </Pressable>
      </Pressable>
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
  const { colors } = useTheme();

  const renderButton = (icon: 'remove' | 'add', enabled: boolean, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      disabled={!enabled}
      accessibilityRole="button"
      accessibilityLabel={`${icon === 'add' ? 'Aumentar' : 'Reducir'} ${label.toLowerCase()}`}
      style={({ pressed }) => [
        styles.stepButton,
        {
          backgroundColor: colors.surfaceStrong,
          opacity: enabled ? 1 : 0.35,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={[styles.stepRow, { backgroundColor: colors.surfaceVariant }]}>
      <Text style={[styles.stepLabel, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.stepControls}>
        {renderButton('remove', canDecrement, onDecrement)}
        <Text style={[styles.stepValue, { color: colors.text }]}>{displayValue}</Text>
        {renderButton('add', canIncrement, onIncrement)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 18,
  },
  title: {
    ...font('700'),
    fontSize: 22,
    letterSpacing: -0.3,
  },
  controls: {
    gap: 8,
    marginVertical: 20,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingLeft: 16,
    paddingRight: 8,
    height: 64,
  },
  stepLabel: {
    ...font('500'),
    fontSize: 15,
  },
  stepControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    ...font('600'),
    fontSize: 20,
    minWidth: 64,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  moveRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
});
