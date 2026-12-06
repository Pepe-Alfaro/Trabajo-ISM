import { Ionicons } from '@expo/vector-icons';
import type { NavigationAction, RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ApiError } from '@/core/api';
import {
  Button,
  ConfirmDialog,
  ErrorState,
  LoadingView,
  Screen,
  TextField,
  useToast,
} from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';
import type { ExerciseSummary } from '@/features/exercises';
import { ExercisePicker } from '@/features/exercises';

import { createRoutine, getRoutine, updateRoutine } from '../api';
import type { ExerciseConfigValues } from '../components/ExerciseConfigSheet';
import { ExerciseConfigSheet } from '../components/ExerciseConfigSheet';
import type { RoutineExerciseDraft } from '../types';
import { formatRestSeconds } from '../utils';

type EditorRouteProp = RouteProp<RootStackParamList, 'RoutineEditor'>;
type EditorNavProp = NativeStackNavigationProp<RootStackParamList, 'RoutineEditor'>;

const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;
const DEFAULT_REST_SECONDS = 90;

function serializeDraft(name: string, exercises: RoutineExerciseDraft[]): string {
  return JSON.stringify({
    name: name.trim(),
    exercises: exercises.map((item) => ({
      exercise_id: item.exercise.id,
      sets: item.sets,
      reps: item.reps,
      rest_seconds: item.rest_seconds,
    })),
  });
}

function isApiErrorShape(err: unknown): err is ApiError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    'code' in err &&
    'message' in err
  );
}

export function RoutineEditorScreen(): React.JSX.Element {
  const route = useRoute<EditorRouteProp>();
  const navigation = useNavigation<EditorNavProp>();
  const routineId = route.params?.routineId;
  const isEditing = Boolean(routineId);

  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(isEditing);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [exercises, setExercises] = useState<RoutineExerciseDraft[]>([]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [exercisesError, setExercisesError] = useState<string | null>(null);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<NavigationAction | null>(null);

  const initialSnapshotRef = useRef<string>(serializeDraft('', []));
  const allowLeaveRef = useRef(false);

  const loadRoutineForEdit = useCallback(async () => {
    if (!routineId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const detail = await getRoutine(routineId);
      const drafts: RoutineExerciseDraft[] = [...detail.exercises]
        .sort((a, b) => a.position - b.position)
        .map((item, idx) => ({
          localKey: `${item.id}-${idx}`,
          exercise: item.exercise,
          sets: item.sets,
          reps: item.reps,
          rest_seconds: item.rest_seconds,
        }));

      setName(detail.name);
      setExercises(drafts);
      initialSnapshotRef.current = serializeDraft(detail.name, drafts);
    } catch {
      setLoadError('No se pudo cargar la rutina para editar.');
    } finally {
      setLoading(false);
    }
  }, [routineId]);

  useEffect(() => {
    if (isEditing) {
      loadRoutineForEdit();
    }
  }, [isEditing, loadRoutineForEdit]);

  const isDirty = useMemo(() => {
    if (loading) return false;
    return serializeDraft(name, exercises) !== initialSnapshotRef.current;
  }, [name, exercises, loading]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (allowLeaveRef.current || !isDirty) {
        return;
      }
      e.preventDefault();
      setPendingLeaveAction(e.data.action);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const handleConfirmLeave = () => {
    const action = pendingLeaveAction;
    setPendingLeaveAction(null);
    allowLeaveRef.current = true;
    if (action) {
      navigation.dispatch(action);
    } else {
      navigation.goBack();
    }
  };

  const handleAddExercises = (picked: ExerciseSummary[]) => {
    setPickerVisible(false);
    if (picked.length === 0) return;

    const timestamp = Date.now();
    const added: RoutineExerciseDraft[] = picked.map((ex, idx) => ({
      localKey: `new-${ex.id}-${timestamp}-${idx}`,
      exercise: {
        id: ex.id,
        name: ex.name,
        muscle_group: ex.muscle_group,
        is_bodyweight: ex.is_bodyweight,
      },
      sets: DEFAULT_SETS,
      reps: DEFAULT_REPS,
      rest_seconds: DEFAULT_REST_SECONDS,
    }));

    setExercises((prev) => [...prev, ...added]);
    setExercisesError(null);
  };

  const handleMoveExercise = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= exercises.length) return;
    setExercises((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleRemoveExercise = (index: number) => {
    setExercises((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveConfig = (values: ExerciseConfigValues) => {
    if (editingIndex === null) return;
    setExercises((prev) =>
      prev.map((item, idx) =>
        idx === editingIndex
          ? {
              ...item,
              sets: values.sets,
              reps: values.reps,
              rest_seconds: values.rest_seconds,
            }
          : item,
      ),
    );
    setEditingIndex(null);
  };

  const validateLocal = (): boolean => {
    let valid = true;
    const trimmed = name.trim();

    if (trimmed.length === 0) {
      setNameError('El nombre de la rutina es obligatorio');
      valid = false;
    } else if (trimmed.length > 60) {
      setNameError('El nombre no puede superar los 60 caracteres');
      valid = false;
    } else {
      setNameError(null);
    }

    if (exercises.length === 0) {
      setExercisesError('Añade al menos un ejercicio a la rutina');
      valid = false;
    } else {
      setExercisesError(null);
    }

    return valid;
  };

  const handleSave = async () => {
    if (saving || !validateLocal()) return;

    setSaving(true);
    setNameError(null);
    setExercisesError(null);

    const payload = {
      name: name.trim(),
      exercises: exercises.map((item) => ({
        exercise_id: item.exercise.id,
        sets: item.sets,
        reps: item.reps,
        rest_seconds: item.rest_seconds,
      })),
    };

    try {
      if (isEditing && routineId) {
        await updateRoutine(routineId, payload);
        showToast({ message: 'Rutina actualizada', type: 'success' });
      } else {
        await createRoutine(payload);
        showToast({ message: 'Rutina creada', type: 'success' });
      }

      allowLeaveRef.current = true;
      navigation.goBack();
    } catch (err) {
      if (isApiErrorShape(err)) {
        if (err.code === 'ROUTINE_NAME_TAKEN') {
          setNameError(err.message || 'Ya existe una rutina con ese nombre');
        } else if (err.code === 'ROUTINE_EMPTY') {
          setExercisesError(err.message || 'Añade al menos un ejercicio a la rutina');
        } else if (err.status === 422 && err.details && err.details.length > 0) {
          const firstDetail = err.details[0];
          const field = firstDetail.loc[firstDetail.loc.length - 1];
          if (field === 'name') {
            setNameError(firstDetail.msg);
          } else {
            setExercisesError(firstDetail.msg);
          }
        } else if (err.field === 'name') {
          setNameError(err.message);
        } else {
          showToast({ message: err.message || 'No se pudo guardar la rutina', type: 'error' });
        }
      } else {
        showToast({
          message: 'Error de conexión al guardar la rutina',
          type: 'error',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const alreadySelectedIds = useMemo(
    () => exercises.map((item) => item.exercise.id),
    [exercises],
  );

  const editingExercise = editingIndex !== null ? exercises[editingIndex] : null;

  if (loading) {
    return (
      <Screen>
        <LoadingView message="Cargando rutina..." />
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen>
        <ErrorState message={loadError} onRetry={loadRoutineForEdit} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={[styles.container, { paddingHorizontal: spacing.md }]}>
        <FlatList
          data={exercises}
          keyExtractor={(item) => item.localKey}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xl }}
          ListHeaderComponent={
            <View style={{ marginBottom: spacing.md, gap: spacing.sm }}>
              <Text style={[styles.screenTitle, { color: colors.text }]}>
                {isEditing ? 'Editar rutina' : 'Nueva rutina'}
              </Text>

              <TextField
                label="Nombre de la rutina"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  if (nameError) setNameError(null);
                }}
                placeholder="Ej. Pierna A, Torso hipertrofia..."
                maxLength={60}
                error={nameError}
              />

              <View style={styles.exercisesHeader}>
                <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                  Ejercicios ({exercises.length})
                </Text>
              </View>

              {exercisesError && (
                <Text style={[styles.errorText, { color: colors.danger }]}>{exercisesError}</Text>
              )}
            </View>
          }
          ListEmptyComponent={
            <View
              style={[
                styles.emptyBox,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  borderRadius: borderRadius.md,
                  padding: spacing.lg,
                  marginBottom: spacing.md,
                },
              ]}
            >
              <Ionicons name="barbell-outline" size={28} color={colors.textMuted} />
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Todavía no has añadido ejercicios a esta rutina.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => (
            <View
              style={[
                styles.exerciseCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: borderRadius.md,
                  padding: spacing.md,
                  marginBottom: spacing.sm,
                },
              ]}
            >
              <View style={styles.exerciseTopRow}>
                <View style={styles.exerciseInfo}>
                  <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={1}>
                    {index + 1}. {item.exercise.name}
                  </Text>
                  <Text style={[styles.exerciseMuscle, { color: colors.textSecondary }]}>
                    {item.exercise.muscle_group.name}
                  </Text>
                </View>

                <View style={styles.reorderGroup}>
                  <Pressable
                    onPress={() => handleMoveExercise(index, -1)}
                    disabled={index === 0}
                    hitSlop={6}
                    style={[styles.iconBtn, { opacity: index === 0 ? 0.3 : 1 }]}
                    accessibilityLabel={`Subir ${item.exercise.name}`}
                  >
                    <Ionicons name="arrow-up" size={18} color={colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleMoveExercise(index, 1)}
                    disabled={index === exercises.length - 1}
                    hitSlop={6}
                    style={[styles.iconBtn, { opacity: index === exercises.length - 1 ? 0.3 : 1 }]}
                    accessibilityLabel={`Bajar ${item.exercise.name}`}
                  >
                    <Ionicons name="arrow-down" size={18} color={colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleRemoveExercise(index)}
                    hitSlop={6}
                    style={styles.iconBtn}
                    accessibilityLabel={`Eliminar ${item.exercise.name}`}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                </View>
              </View>

              <Pressable
                onPress={() => setEditingIndex(index)}
                style={({ pressed }) => [
                  styles.configPill,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderRadius: borderRadius.sm,
                    marginTop: spacing.sm,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Ionicons name="options-outline" size={16} color={colors.primary} />
                <Text style={[styles.configText, { color: colors.text }]}>
                  {item.sets} × {item.reps} · {formatRestSeconds(item.rest_seconds)}
                </Text>
                <Text style={[styles.configAction, { color: colors.primary }]}>Configurar</Text>
              </Pressable>
            </View>
          )}
          ListFooterComponent={
            <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              <Button
                title="+ Añadir ejercicios"
                variant="secondary"
                onPress={() => setPickerVisible(true)}
              />
              <Button title="Guardar" loading={saving} onPress={handleSave} />
            </View>
          }
        />
      </View>

      <ExercisePicker
        visible={pickerVisible}
        multiple
        alreadySelectedIds={alreadySelectedIds}
        onConfirm={handleAddExercises}
        onCancel={() => setPickerVisible(false)}
      />

      {editingExercise && (
        <ExerciseConfigSheet
          visible={editingIndex !== null}
          exerciseName={editingExercise.exercise.name}
          initialValues={{
            sets: editingExercise.sets,
            reps: editingExercise.reps,
            rest_seconds: editingExercise.rest_seconds,
          }}
          onConfirm={handleSaveConfig}
          onCancel={() => setEditingIndex(null)}
        />
      )}

      <ConfirmDialog
        visible={pendingLeaveAction !== null}
        title="Cambios sin guardar"
        message="Tienes cambios sin guardar en esta rutina. ¿Seguro que quieres salir?"
        confirmText="Descartar cambios"
        cancelText="Seguir editando"
        variant="danger"
        onConfirm={handleConfirmLeave}
        onCancel={() => setPendingLeaveAction(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  exercisesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
  },
  emptyBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
  },
  exerciseCard: {
    borderWidth: 1,
  },
  exerciseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  exerciseInfo: {
    flex: 1,
    gap: 2,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '700',
  },
  exerciseMuscle: {
    fontSize: 13,
  },
  reorderGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    padding: 6,
  },
  configPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  configText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  configAction: {
    fontSize: 13,
    fontWeight: '700',
  },
});

