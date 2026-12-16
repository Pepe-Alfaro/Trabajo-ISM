import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionSheet, type ActionSheetOption, ConfirmDialog } from '@/core/components';
import { formatNumber, formatRest, formatSet } from '@/core/format';
import { font, useTheme } from '@/core/theme';

import type { CompleteResult } from '../store';
import type { ExerciseEntry, SetEntry } from '../types';
import { setLabel, workingNumber } from '../utils';
import type { KeypadField } from './Keypad';

export type EditingCell = {
  exerciseLocalId: string;
  setLocalId: string;
  field: KeypadField;
};

export type ExerciseBlockProps = {
  entry: ExerciseEntry;
  editing: EditingCell | null;
  draftText: string;
  onSelectCell: (setLocalId: string, field: KeypadField) => void;
  onAddSet: () => void;
  onRemoveSet: (setLocalId: string) => void;
  onAddDropSet: (afterSetLocalId: string) => void;
  onSetDropSet: (setLocalId: string, isDrop: boolean) => void;
  onToggleSetComplete: (setLocalId: string) => CompleteResult;
  onRemoveExercise: () => void;
  onInvalidComplete: (result: CompleteResult) => void;
  weightStep: number;
  onApplyWeight: (weightKg: number) => void;
};

function suggestedWeight(entry: ExerciseEntry, step: number): number | null {
  const target = entry.targetReps;
  if (!target || entry.exercise.is_bodyweight || entry.previous.length === 0) return null;
  if (entry.sets.some((s) => s.completed || s.weightEdited)) return null;
  if (!entry.previous.every((p) => p.reps >= target)) return null;
  const top = Math.max(...entry.previous.map((p) => p.weightKg));
  return top > 0 ? Math.round((top + step) * 100) / 100 : null;
}

function Cell({
  value,
  state,
  edited,
  onPress,
  accessibilityLabel,
  width,
}: {
  value: string;
  state: 'done' | 'editing' | 'todo';
  edited: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  width: number;
}): React.JSX.Element {
  const { colors } = useTheme();
  const done = state === 'done';
  const editing = state === 'editing';
  const flash = useRef(new Animated.Value(0)).current;
  const lastValue = useRef(value);
  const lastState = useRef(state);

  useEffect(() => {
    const changedOnItsOwn =
      value !== lastValue.current && state === 'todo' && lastState.current === 'todo';
    lastValue.current = value;
    lastState.current = state;
    if (!changedOnItsOwn) return;
    flash.setValue(1);
    Animated.timing(flash, {
      toValue: 0,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [value, state, flash]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.cell,
        {
          width,
          backgroundColor: done ? 'transparent' : colors.surfaceVariant,
          borderColor: editing ? colors.primary : 'transparent',
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.flash, { backgroundColor: colors.primarySoft, opacity: flash }]}
      />
      <Text
        style={[
          styles.cellText,
          { color: done || editing || edited ? colors.text : colors.textFaint },
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
      {editing ? <View style={[styles.caret, { backgroundColor: colors.primary }]} /> : null}
    </Pressable>
  );
}

export function ExerciseBlock({
  entry,
  editing,
  draftText,
  onSelectCell,
  onAddSet,
  onRemoveSet,
  onAddDropSet,
  onSetDropSet,
  onToggleSetComplete,
  onRemoveExercise,
  onInvalidComplete,
  weightStep,
  onApplyWeight,
}: ExerciseBlockProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const [menuVisible, setMenuVisible] = useState(false);
  const [setMenu, setSetMenu] = useState<SetEntry | null>(null);
  const [confirmRemoveExercise, setConfirmRemoveExercise] = useState(false);

  const completed = entry.sets.filter((s) => s.completed).length;
  const suggestion = suggestedWeight(entry, weightStep);
  const meta = `${entry.sets.length} ${entry.sets.length === 1 ? 'serie' : 'series'}${
    entry.restSeconds > 0 ? ` · Descanso ${formatRest(entry.restSeconds)}` : ''
  }`;

  const setMenuIndex = setMenu ? entry.sets.findIndex((s) => s.localId === setMenu.localId) : -1;

  const addDropToLastSet = () => {
    const last = entry.sets[entry.sets.length - 1];
    if (last) onAddDropSet(last.localId);
  };

  const requestRemoveExercise = () => {
    if (completed > 0) {
      setConfirmRemoveExercise(true);
    } else {
      onRemoveExercise();
    }
  };

  const setMenuOptions: ActionSheetOption[] = [];
  if (setMenu) {
    setMenuOptions.push({
      label: 'Añadir drop set',
      icon: 'trending-down',
      onPress: () => onAddDropSet(setMenu.localId),
    });
    if (setMenuIndex > 0) {
      setMenuOptions.push({
        label: setMenu.isDrop ? 'Convertir en serie normal' : 'Marcar como drop set',
        icon: setMenu.isDrop ? 'reorder-two-outline' : 'arrow-down-outline',
        onPress: () => onSetDropSet(setMenu.localId, !setMenu.isDrop),
      });
    }
    setMenuOptions.push(
      entry.sets.length <= 1
        ? {
            label: 'Quitar ejercicio',
            icon: 'trash-outline',
            tone: 'danger',
            onPress: requestRemoveExercise,
          }
        : {
            label: 'Eliminar serie',
            icon: 'trash-outline',
            tone: 'danger',
            onPress: () => onRemoveSet(setMenu.localId),
          },
    );
  }

  const renderSet = (set: SetEntry, index: number) => {
    const number = workingNumber(entry.sets, index);
    const label = setLabel(entry.sets, index);
    const previous = number === null ? undefined : entry.previous[number - 1];
    const isEditingRow = editing?.setLocalId === set.localId;
    const weightValue = set.weightKg === null ? '—' : formatNumber(set.weightKg, 2);
    const repsValue = set.reps === null ? '—' : String(set.reps);
    const weightEditing = isEditingRow && editing?.field === 'weight';
    const repsEditing = isEditingRow && editing?.field === 'reps';
    const baseState = set.completed ? 'done' : 'todo';

    return (
      <Pressable
        key={set.localId}
        onLongPress={() => setSetMenu(set)}
        delayLongPress={350}
        accessibilityHint="Mantén pulsado para ver más opciones"
        style={[
          styles.setRow,
          {
            backgroundColor: set.completed
              ? colors.primarySoft
              : isEditingRow
                ? colors.surface
                : 'transparent',
          },
        ]}
      >
        <Pressable
          onPress={() => setSetMenu(set)}
          accessibilityRole="button"
          accessibilityLabel={`Opciones de ${label}`}
          hitSlop={{ top: 14, bottom: 14, left: 8, right: 4 }}
          style={({ pressed }) => [
            styles.setNumber,
            {
              backgroundColor: colors.surfaceVariant,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            },
          ]}
        >
          <Text
            style={[
              styles.setNumberText,
              {
                color:
                  set.completed || number === null
                    ? accent
                    : isEditingRow
                      ? colors.text
                      : colors.textMuted,
              },
            ]}
          >
            {number ?? 'D'}
          </Text>
        </Pressable>
        <Text style={[styles.previous, { color: colors.textMuted }]} numberOfLines={1}>
          {previous ? formatSet(previous.weightKg, previous.reps) : '—'}
        </Text>
        <Cell
          width={80}
          value={weightEditing ? draftText : weightValue}
          state={weightEditing ? 'editing' : baseState}
          edited={set.weightEdited ?? false}
          onPress={() => onSelectCell(set.localId, 'weight')}
          accessibilityLabel={`Peso, ${label}: ${weightValue} kilos`}
        />
        <Cell
          width={64}
          value={repsEditing ? draftText : repsValue}
          state={repsEditing ? 'editing' : baseState}
          edited={set.repsEdited ?? false}
          onPress={() => onSelectCell(set.localId, 'reps')}
          accessibilityLabel={`Repeticiones, ${label}: ${repsValue}`}
        />
        <Pressable
          onPress={() => {
            const result = onToggleSetComplete(set.localId);
            if (result !== 'ok') onInvalidComplete(result);
          }}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: set.completed }}
          accessibilityLabel={`${label} completada`}
          hitSlop={4}
          style={({ pressed }) => [
            styles.check,
            set.completed
              ? { backgroundColor: colors.primary }
              : { borderWidth: 2, borderColor: colors.surfaceStrong },
            { transform: [{ scale: pressed ? 0.94 : 1 }] },
          ]}
        >
          {set.completed ? <Ionicons name="checkmark" size={24} color={colors.primaryText} /> : null}
        </Pressable>
      </Pressable>
    );
  };

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {entry.exercise.name}
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>{meta}</Text>
        </View>
        <Pressable
          onPress={() => setMenuVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={`Opciones de ${entry.exercise.name}`}
          hitSlop={6}
          style={styles.more}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.textMuted} />
        </Pressable>
      </View>

      {suggestion !== null ? (
        <Pressable
          onPress={() => onApplyWeight(suggestion)}
          accessibilityRole="button"
          accessibilityLabel={`Completaste todas las repeticiones la última vez. Probar con ${formatNumber(suggestion, 2)} kilos`}
          style={({ pressed }) => [
            styles.suggestion,
            { backgroundColor: colors.primarySoft, transform: [{ scale: pressed ? 0.98 : 1 }] },
          ]}
        >
          <Ionicons name="trending-up" size={16} color={accent} />
          <Text style={[styles.suggestionText, { color: colors.text }]} numberOfLines={1}>
            Completaste todas las reps ·{' '}
            <Text style={[styles.suggestionAction, { color: accent }]}>
              Probar {formatNumber(suggestion, 2)} kg
            </Text>
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.columns}>
        <Text
          style={[styles.columnLabel, styles.colSetLabel, { color: colors.textFaint }]}
          numberOfLines={1}
        >
          Serie
        </Text>
        <Text style={[styles.columnLabel, styles.colPrev, { color: colors.textFaint }]}>Anterior</Text>
        <Text style={[styles.columnLabel, styles.colKg, { color: colors.textFaint }]}>kg</Text>
        <Text style={[styles.columnLabel, styles.colReps, { color: colors.textFaint }]}>Reps</Text>
        <View style={styles.colCheck} />
      </View>

      <View style={styles.sets}>{entry.sets.map(renderSet)}</View>

      <View style={styles.addRow}>
        <Pressable
          onPress={onAddSet}
          accessibilityRole="button"
          accessibilityLabel="Añadir serie"
          style={({ pressed }) => [
            styles.addSet,
            { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.985 : 1 }] },
          ]}
        >
          <Ionicons name="add" size={20} color={colors.textSecondary} />
          <Text style={[styles.addSetText, { color: colors.textSecondary }]}>Añadir serie</Text>
        </Pressable>
        <Pressable
          onPress={addDropToLastSet}
          accessibilityRole="button"
          accessibilityLabel="Añadir drop set"
          style={({ pressed }) => [
            styles.addSet,
            { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.985 : 1 }] },
          ]}
        >
          <Ionicons name="trending-down" size={20} color={colors.textSecondary} />
          <Text style={[styles.addSetText, { color: colors.textSecondary }]}>Drop set</Text>
        </Pressable>
      </View>

      <ActionSheet
        visible={menuVisible}
        title={entry.exercise.name}
        onClose={() => setMenuVisible(false)}
        options={[
          { label: 'Añadir serie', icon: 'add', onPress: onAddSet },
          {
            label: 'Quitar ejercicio',
            icon: 'trash-outline',
            tone: 'danger',
            onPress: requestRemoveExercise,
          },
        ]}
      />

      <ActionSheet
        visible={setMenu !== null}
        title={setMenuIndex >= 0 ? setLabel(entry.sets, setMenuIndex) : undefined}
        onClose={() => setSetMenu(null)}
        options={setMenuOptions}
      />

      <ConfirmDialog
        visible={confirmRemoveExercise}
        title="¿Quitar ejercicio?"
        message={`Perderás ${completed === 1 ? 'la serie registrada' : `las ${completed} series registradas`} de ${entry.exercise.name}.`}
        confirmText="Quitar"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          setConfirmRemoveExercise(false);
          onRemoveExercise();
        }}
        onCancel={() => setConfirmRemoveExercise(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    paddingHorizontal: 12,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 4,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...font('600'),
    fontSize: 18,
  },
  meta: {
    ...font('400'),
    fontSize: 13,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 8,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  suggestionText: {
    ...font('500'),
    flex: 1,
    fontSize: 13,
  },
  suggestionAction: {
    ...font('700'),
  },
  more: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 4,
  },
  columnLabel: {
    ...font('600'),
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  colSetLabel: {
    width: 40,
    marginRight: -8,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  colPrev: {
    flex: 1,
  },
  colKg: {
    width: 80,
    textAlign: 'center',
  },
  colReps: {
    width: 64,
    textAlign: 'center',
  },
  colCheck: {
    width: 48,
  },
  sets: {
    gap: 4,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 60,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  setNumber: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setNumberText: {
    ...font('600'),
    fontSize: 15,
  },
  previous: {
    ...font('500'),
    flex: 1,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  cell: {
    height: 48,
    borderRadius: 12,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flash: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 10,
  },
  cellText: {
    ...font('600'),
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  caret: {
    width: 2,
    height: 20,
    marginLeft: 2,
    borderRadius: 1,
  },
  check: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  addSet: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addSetText: {
    ...font('600'),
    fontSize: 15,
  },
});
