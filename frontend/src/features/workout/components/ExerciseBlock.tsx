import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button, ConfirmDialog } from '@/core/components';
import { useTheme } from '@/core/theme';

import type { ExerciseEntry, SetEntry } from '../types';
import { formatRestClock } from '../utils';
import { SetRow } from './SetRow';

const SWIPE_DELETE_THRESHOLD = -80;

type SwipeableSetRowProps = {
  set: SetEntry;
  previous?: { setNumber: number; weightKg: number; reps: number };
  onUpdate: (patch: { weightKg?: number | null; reps?: number | null }) => void;
  onToggleComplete: () => boolean;
  onSwipeDelete: () => void;
};

function SwipeableSetRow({
  set,
  previous,
  onUpdate,
  onToggleComplete,
  onSwipeDelete,
}: SwipeableSetRowProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  const translateX = useRef(new Animated.Value(0)).current;
  const onSwipeDeleteRef = useRef(onSwipeDelete);
  onSwipeDeleteRef.current = onSwipeDelete;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gestureState) =>
          gestureState.dx < -12 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5,
        onPanResponderMove: (_evt, gestureState) => {
          const clamped = Math.min(0, Math.max(-120, gestureState.dx));
          translateX.setValue(clamped);
        },
        onPanResponderRelease: (_evt, gestureState) => {
          if (gestureState.dx <= SWIPE_DELETE_THRESHOLD) {
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
            }).start();
            onSwipeDeleteRef.current();
            return;
          }
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [translateX],
  );

  return (
    <View style={[styles.swipeContainer, { borderRadius: borderRadius.sm }]}>
      <View style={[styles.deleteBackdrop, { backgroundColor: colors.danger }]}>
        <Ionicons name="trash-outline" size={16} color={colors.dangerText} />
        <Text style={[styles.deleteLabel, { color: colors.dangerText }]}>Eliminar</Text>
      </View>

      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        <SetRow
          set={set}
          previous={previous}
          onUpdate={onUpdate}
          onToggleComplete={onToggleComplete}
        />
      </Animated.View>
    </View>
  );
}

export type ExerciseBlockProps = {
  entry: ExerciseEntry;
  onAddSet: () => void;
  onRemoveSet: (setLocalId: string) => void;
  onUpdateSet: (
    setLocalId: string,
    patch: { weightKg?: number | null; reps?: number | null },
  ) => void;
  onToggleSetComplete: (setLocalId: string) => boolean;
  onRemoveExercise: () => void;
};

export function ExerciseBlock({
  entry,
  onAddSet,
  onRemoveSet,
  onUpdateSet,
  onToggleSetComplete,
  onRemoveExercise,
}: ExerciseBlockProps): React.JSX.Element {
  const { colors, spacing, borderRadius } = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);
  const [confirmRemoveExercise, setConfirmRemoveExercise] = useState(false);
  const [pendingDeleteSet, setPendingDeleteSet] = useState<SetEntry | null>(null);
  const [confirmOnlySetDelete, setConfirmOnlySetDelete] = useState(false);

  const handleRequestRemoveSet = (set: SetEntry) => {
    if (entry.sets.length <= 1) {
      setConfirmOnlySetDelete(true);
      return;
    }
    if (set.completed) {
      setPendingDeleteSet(set);
      return;
    }
    onRemoveSet(set.localId);
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          gap: spacing.sm,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={2}>
            {entry.exercise.name}
          </Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {entry.exercise.muscle_group.name} · Descanso {formatRestClock(entry.restSeconds)}
          </Text>
        </View>

        <Pressable
          onPress={() => setMenuVisible(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Opciones de ${entry.exercise.name}`}
          style={({ pressed }) => [
            styles.menuButton,
            {
              backgroundColor: colors.surfaceVariant,
              borderRadius: borderRadius.full,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={[styles.tableHeader, { paddingHorizontal: spacing.xs }]}>
        <Text style={[styles.headerCell, styles.setCol, { color: colors.textMuted }]}>
          Serie
        </Text>
        <Text style={[styles.headerCell, styles.prevCol, { color: colors.textMuted }]}>
          Anterior
        </Text>
        <Text style={[styles.headerCell, styles.inputCol, { color: colors.textMuted }]}>
          kg
        </Text>
        <Text style={[styles.headerCell, styles.inputCol, { color: colors.textMuted }]}>
          Reps
        </Text>
        <View style={styles.checkCol}>
          <Ionicons name="checkmark" size={14} color={colors.textMuted} />
        </View>
      </View>

      <View style={{ gap: spacing.xs }}>
        {entry.sets.map((set, index) => (
          <SwipeableSetRow
            key={set.localId}
            set={set}
            previous={entry.previous[index]}
            onUpdate={(patch) => onUpdateSet(set.localId, patch)}
            onToggleComplete={() => onToggleSetComplete(set.localId)}
            onSwipeDelete={() => handleRequestRemoveSet(set)}
          />
        ))}
      </View>

      <Button
        title="+ Añadir serie"
        variant="secondary"
        onPress={onAddSet}
        style={styles.addSetButton}
      />

      <Modal
        visible={menuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuVisible(false)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuVisible(false)}>
          <View
            style={[
              styles.menuSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.sm,
              },
            ]}
          >
            <Pressable
              onPress={() => {
                setMenuVisible(false);
                setConfirmRemoveExercise(true);
              }}
              style={({ pressed }) => [
                styles.menuOption,
                {
                  borderRadius: borderRadius.sm,
                  backgroundColor: pressed ? colors.surfaceVariant : 'transparent',
                  padding: spacing.sm,
                },
              ]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={[styles.menuOptionText, { color: colors.danger }]}>
                Eliminar ejercicio
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <ConfirmDialog
        visible={confirmRemoveExercise}
        title="Eliminar ejercicio"
        message={`¿Quieres quitar "${entry.exercise.name}" de este entrenamiento?`}
        confirmText="Eliminar ejercicio"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          setConfirmRemoveExercise(false);
          onRemoveExercise();
        }}
        onCancel={() => setConfirmRemoveExercise(false)}
      />

      <ConfirmDialog
        visible={pendingDeleteSet !== null}
        title="Eliminar serie completada"
        message={
          pendingDeleteSet
            ? `¿Seguro que quieres borrar la serie ${pendingDeleteSet.setNumber}? Ya está marcada como completada.`
            : ''
        }
        confirmText="Eliminar"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          if (pendingDeleteSet) {
            onRemoveSet(pendingDeleteSet.localId);
          }
          setPendingDeleteSet(null);
        }}
        onCancel={() => setPendingDeleteSet(null)}
      />

      <ConfirmDialog
        visible={confirmOnlySetDelete}
        title="Última serie del ejercicio"
        message={`Es la única serie de "${entry.exercise.name}". ¿Quieres eliminar el ejercicio completo?`}
        confirmText="Eliminar ejercicio"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          setConfirmOnlySetDelete(false);
          onRemoveExercise();
        }}
        onCancel={() => setConfirmOnlySetDelete(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
    fontWeight: '500',
  },
  menuButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  headerCell: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  setCol: {
    width: 28,
  },
  prevCol: {
    width: 68,
  },
  inputCol: {
    flex: 1,
  },
  checkCol: {
    width: 36,
    alignItems: 'center',
  },
  swipeContainer: {
    overflow: 'hidden',
    position: 'relative',
  },
  deleteBackdrop: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    gap: 6,
  },
  deleteLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  addSetButton: {
    marginTop: 4,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  menuSheet: {
    width: '100%',
    maxWidth: 280,
    borderWidth: 1,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuOptionText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
