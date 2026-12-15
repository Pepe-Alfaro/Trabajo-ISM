import { Ionicons } from '@expo/vector-icons';
import type { NavigationAction, RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ApiError } from '@/core/api';
import {
  ConfirmDialog,
  ErrorState,
  LoadingView,
  NavBar,
  Overline,
  Screen,
  TextAction,
  TextField,
  useToast,
} from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useSettings } from '@/core/settings';
import { font, useTheme } from '@/core/theme';
import type { ExerciseSummary } from '@/features/exercises';
import { useOptionalCommunity } from '@/features/community/CommunityContext';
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
  const trainWith = route.params?.trainWith;
  const isEditing = Boolean(routineId);
  const community = useOptionalCommunity();

  const { colors } = useTheme();
  const defaultRestSeconds = useSettings((state) => state.defaultRestSeconds);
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
      rest_seconds: defaultRestSeconds,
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
        const created = await createRoutine(payload);
        if (trainWith && community) {
          allowLeaveRef.current = true;
          navigation.goBack();
          void community.trainTogether(trainWith, created.id);
          return;
        }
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

  const header = (
    <NavBar
      left={<TextAction label="Cancelar" tone="muted" onPress={() => navigation.goBack()} />}
      title={isEditing ? 'Editar rutina' : 'Nueva rutina'}
      right={
        <TextAction
          label={saving ? 'Guardando…' : trainWith ? 'Empezar' : 'Guardar'}
          tone="primary"
          onPress={handleSave}
          disabled={saving || loading || Boolean(loadError)}
        />
      }
    />
  );

  if (loading) {
    return (
      <Screen>
        {header}
        <LoadingView message="Cargando rutina..." />
      </Screen>
    );
  }

  if (loadError) {
    return (
      <Screen>
        {header}
        <ErrorState message={loadError} onRetry={loadRoutineForEdit} />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <FlatList
        alwaysBounceVertical={false}
        data={exercises}
        keyExtractor={(item) => item.localKey}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <TextField
              label="Nombre"
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (nameError) setNameError(null);
              }}
              placeholder="Push, Pierna, Full body…"
              maxLength={60}
              error={nameError}
            />
            {trainWith ? (
              <View style={[styles.trainBanner, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="people" size={18} color={colors.primaryStrong} />
                <Text style={[styles.trainBannerText, { color: colors.text }]}>
                  Al pulsar Empezar, @{trainWith.username} y tú haréis esta rutina juntos.
                </Text>
              </View>
            ) : null}
            <Overline style={styles.sectionLabel}>Ejercicios · {exercises.length}</Overline>
            {exercisesError ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>{exercisesError}</Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Pressable
            onPress={() => setPickerVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Añadir ejercicios"
            style={({ pressed }) => [
              styles.emptyBox,
              {
                borderColor: colors.primary,
                backgroundColor: colors.primarySoft,
                transform: [{ scale: pressed ? 0.985 : 1 }],
              },
            ]}
          >
            <View style={[styles.emptyIcon, { backgroundColor: colors.primary }]}>
              <Ionicons name="add" size={26} color={colors.primaryText} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Añadir ejercicios</Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              Elige los ejercicios de esta rutina y luego ajusta sus series, repeticiones y descanso.
            </Text>
          </Pressable>
        }
        ListFooterComponent={
          exercises.length > 0 ? (
            <Pressable
              onPress={() => setPickerVisible(true)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.addMore,
                { borderColor: colors.surfaceStrong, transform: [{ scale: pressed ? 0.985 : 1 }] },
              ]}
            >
              <Ionicons name="add" size={22} color={colors.text} />
              <Text style={[styles.addMoreText, { color: colors.text }]}>Añadir ejercicio</Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <Pressable
            onPress={() => setEditingIndex(index)}
            accessibilityRole="button"
            accessibilityHint="Configurar series, repeticiones y descanso"
            style={({ pressed }) => [
              styles.exerciseCard,
              {
                backgroundColor: colors.surface,
                borderColor: editingIndex === index ? colors.primary : 'transparent',
                transform: [{ scale: pressed ? 0.985 : 1 }],
              },
            ]}
          >
            <View style={styles.exerciseTopRow}>
              <Ionicons name="reorder-two" size={22} color={colors.textMuted} />
              <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={1}>
                {item.exercise.name}
              </Text>
              <Pressable
                onPress={() => handleRemoveExercise(index)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${item.exercise.name}`}
                style={styles.removeButton}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <View style={styles.statsRow}>
              {[
                { label: 'Series', value: String(item.sets) },
                { label: 'Reps', value: String(item.reps) },
                { label: 'Descanso', value: formatRestSeconds(item.rest_seconds) },
              ].map((stat) => (
                <View
                  key={stat.label}
                  style={[styles.statBox, { backgroundColor: colors.surfaceVariant }]}
                >
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                    {stat.label}
                  </Text>
                  <Text style={[styles.statValue, { color: colors.text }]}>{stat.value}</Text>
                </View>
              ))}
            </View>
          </Pressable>
        )}
      />

      <ExercisePicker
        visible={pickerVisible}
        multiple
        alreadySelectedIds={alreadySelectedIds}
        onConfirm={handleAddExercises}
        onCancel={() => setPickerVisible(false)}
      />

      {editingExercise && editingIndex !== null ? (
        <ExerciseConfigSheet
          visible
          exerciseName={editingExercise.exercise.name}
          initialValues={{
            sets: editingExercise.sets,
            reps: editingExercise.reps,
            rest_seconds: editingExercise.rest_seconds,
          }}
          onConfirm={handleSaveConfig}
          onCancel={() => setEditingIndex(null)}
          onMoveUp={
            editingIndex > 0
              ? () => {
                  handleMoveExercise(editingIndex, -1);
                  setEditingIndex(editingIndex - 1);
                }
              : undefined
          }
          onMoveDown={
            editingIndex < exercises.length - 1
              ? () => {
                  handleMoveExercise(editingIndex, 1);
                  setEditingIndex(editingIndex + 1);
                }
              : undefined
          }
        />
      ) : null}

      <ConfirmDialog
        visible={pendingLeaveAction !== null}
        title="¿Descartar cambios?"
        message="Tienes cambios sin guardar en esta rutina."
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
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  listHeader: {
    paddingTop: 8,
  },
  sectionLabel: {
    marginTop: 28,
    marginBottom: 12,
    marginLeft: 4,
  },
  errorText: {
    ...font('500'),
    fontSize: 13,
    marginBottom: 12,
    marginLeft: 4,
  },
  separator: {
    height: 12,
  },
  emptyBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  exerciseCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 16,
  },
  exerciseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exerciseName: {
    ...font('600'),
    flex: 1,
    fontSize: 17,
  },
  removeButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  statBox: {
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  statLabel: {
    ...font('500'),
    fontSize: 12,
  },
  statValue: {
    ...font('600'),
    fontSize: 17,
    marginTop: 2,
  },
  trainBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    marginTop: 12,
  },
  trainBannerText: {
    ...font('500'),
    fontSize: 14,
    lineHeight: 19,
    flex: 1,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    ...font('600'),
    fontSize: 17,
  },
  addMore: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
  },
  addMoreText: {
    ...font('600'),
    fontSize: 16,
  },
});
