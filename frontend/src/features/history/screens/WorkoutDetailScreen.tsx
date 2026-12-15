import { Ionicons } from '@expo/vector-icons';
import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ApiError } from '@/core/api';
import {
  Button,
  ErrorState,
  LoadingView,
  NavBar,
  Screen,
  useToast,
} from '@/core/components';
import {
  estimateOneRepMax,
  formatDayMonth,
  formatNumber,
  formatTime,
  weekdayName,
} from '@/core/format';
import { useBottomSpace } from '@/core/hooks';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';
import { listRoutines } from '@/features/routines';
import { useWorkoutStore } from '@/features/workout/store';
import { workingNumber } from '@/features/workout/utils';

import { getWorkoutDetail } from '../api';
import type { WorkoutDetail, WorkoutDetailExercise } from '../types';

type WorkoutDetailRouteProp = RouteProp<RootStackParamList, 'WorkoutDetail'>;
type WorkoutDetailNavProp = NativeStackNavigationProp<RootStackParamList, 'WorkoutDetail'>;

function isNotFoundError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'status' in err && (err as ApiError).status === 404;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function bestSetIndex(exercise: WorkoutDetailExercise): number {
  let best = -1;
  let bestScore = -1;
  exercise.sets.forEach((set, index) => {
    if (!set.completed) return;
    const score = estimateOneRepMax(set.weight_kg, set.reps) || set.reps / 1000;
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}

function ExerciseCard({
  exercise,
  onOpenProgress,
}: {
  exercise: WorkoutDetailExercise;
  onOpenProgress: () => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const best = bestSetIndex(exercise);
  return (
    <View style={[styles.exerciseCard, { backgroundColor: colors.surface }]}>
      <Pressable
        onPress={onOpenProgress}
        accessibilityRole="button"
        accessibilityHint="Ver progreso del ejercicio"
        style={styles.exerciseHeader}
      >
        <View style={styles.flex}>
          <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={2}>
            {exercise.exercise.name}
          </Text>
          <Text style={[styles.exerciseMuscle, { color: colors.textMuted }]}>
            {exercise.exercise.muscle_group.name}
          </Text>
        </View>
        <Ionicons name="trending-up" size={20} color={colors.textMuted} />
      </Pressable>
      {exercise.sets.map((set, index) => {
        const isBest = index === best;
        return (
          <View
            key={`${set.set_number}-${index}`}
            style={[styles.setRow, { borderTopColor: colors.border }]}
          >
            <Text
              style={[styles.setNumber, { color: set.is_drop ? colors.textSecondary : colors.textMuted }]}
              accessibilityLabel={set.is_drop ? 'Drop set' : undefined}
            >
              {workingNumber(
                exercise.sets.map((s) => ({ isDrop: s.is_drop })),
                index,
              ) ?? 'D'}
            </Text>
            <Text
              style={[
                styles.setValue,
                { color: set.completed ? colors.text : colors.textFaint },
              ]}
            >
              {set.weight_kg > 0 ? `${formatNumber(set.weight_kg, 2)} kg` : 'Peso corporal'} ×{' '}
              {set.reps}
            </Text>
            {isBest ? (
              <View style={[styles.bestBadge, { backgroundColor: colors.primarySoft }]}>
                <Text style={[styles.bestText, { color: accent }]}>Mejor serie</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export function WorkoutDetailScreen(): React.JSX.Element {
  const route = useRoute<WorkoutDetailRouteProp>();
  const navigation = useNavigation<WorkoutDetailNavProp>();
  const { workoutId } = route.params;
  const { colors } = useTheme();
  const bottomSpace = useBottomSpace();
  const { showToast } = useToast();
  const startWorkout = useWorkoutStore((state) => state.startWorkout);
  const activeWorkoutId = useWorkoutStore((state) => state.workoutId);

  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [repeatRoutineId, setRepeatRoutineId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getWorkoutDetail(workoutId);
      setDetail(data);
      if (data.routine_name) {
        try {
          const routines = await listRoutines();
          const match = routines.find((r) => r.name === data.routine_name);
          setRepeatRoutineId(match?.id ?? null);
        } catch {
          setRepeatRoutineId(null);
        }
      }
    } catch (err) {
      if (isNotFoundError(err)) {
        showToast({ message: 'Entrenamiento no encontrado', type: 'error' });
        navigation.goBack();
        return;
      }
      setError('No se pudo cargar el detalle del entrenamiento.');
    } finally {
      setLoading(false);
    }
  }, [workoutId, navigation, showToast]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleRepeat = async () => {
    if (activeWorkoutId) {
      navigation.navigate('ActiveWorkout');
      return;
    }
    if (!repeatRoutineId || starting) return;
    setStarting(true);
    try {
      await startWorkout(repeatRoutineId);
      if (useWorkoutStore.getState().workoutId) navigation.navigate('ActiveWorkout');
    } catch {
      showToast({ message: 'No se pudo empezar el entrenamiento', type: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const nav = <NavBar onBack={() => navigation.goBack()} title="Entreno" />;

  if (loading) {
    return (
      <Screen>
        {nav}
        <LoadingView message="Cargando entrenamiento..." />
      </Screen>
    );
  }

  if (error || !detail) {
    return (
      <Screen>
        {nav}
        <ErrorState message={error ?? 'No se encontró el entrenamiento'} onRetry={loadDetail} />
      </Screen>
    );
  }

  const started = new Date(detail.started_at);
  const exercises = [...detail.exercises].sort((a, b) => a.position - b.position);
  const completedSets = exercises.reduce(
    (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
    0,
  );
  const volume = exercises.reduce(
    (acc, ex) =>
      acc + ex.sets.reduce((sum, s) => (s.completed ? sum + s.weight_kg * s.reps : sum), 0),
    0,
  );
  const sharedLabel = detail.shared_with
    ? detail.shared_with.user_id === null
      ? 'Entrenado con un usuario eliminado'
      : `Entrenado con @${detail.shared_with.username}`
    : null;

  const stats = [
    { label: 'Duración', value: String(Math.max(1, Math.round(detail.duration_seconds / 60))), unit: 'min' },
    { label: 'Volumen', value: formatNumber(volume, 0), unit: 'kg' },
    { label: 'Series', value: String(completedSets), unit: null },
  ];

  return (
    <Screen>
      {nav}
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.date, { color: colors.textSecondary }]}>
          {capitalize(weekdayName(started))} {formatDayMonth(started)} · {formatTime(started)}
        </Text>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {detail.routine_name ?? 'Entreno libre'}
        </Text>

        <View style={styles.stats}>
          {stats.map((stat) => (
            <View key={stat.label} style={[styles.stat, { backgroundColor: colors.surface }]}>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{stat.label}</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {stat.value}
                {stat.unit ? (
                  <Text style={[styles.statUnit, { color: colors.textMuted }]}> {stat.unit}</Text>
                ) : null}
              </Text>
            </View>
          ))}
        </View>

        {sharedLabel ? (
          <View style={[styles.shared, { backgroundColor: colors.surface }]}>
            <Ionicons name="people-outline" size={18} color={colors.textSecondary} />
            <Text style={[styles.sharedText, { color: colors.textSecondary }]}>{sharedLabel}</Text>
          </View>
        ) : null}

        <View style={styles.exercises}>
          {exercises.map((exercise) => (
            <ExerciseCard
              key={`${exercise.position}-${exercise.exercise.id}`}
              exercise={exercise}
              onOpenProgress={() =>
                navigation.navigate('ExerciseProgress', {
                  exerciseId: exercise.exercise.id,
                  exerciseName: exercise.exercise.name,
                })
              }
            />
          ))}
        </View>
      </ScrollView>

      {repeatRoutineId ? (
        <View style={[styles.footer, { paddingBottom: bottomSpace }]}>
          <Button
            title={activeWorkoutId ? 'Volver al entreno en curso' : 'Repetir entrenamiento'}
            loading={starting}
            onPress={handleRepeat}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  date: {
    ...font('500'),
    fontSize: 14,
    paddingHorizontal: 4,
  },
  title: {
    ...font('700'),
    fontSize: 30,
    letterSpacing: -0.6,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 20,
  },
  stat: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
  },
  statLabel: {
    ...font('500'),
    fontSize: 12,
  },
  statValue: {
    ...font('600'),
    fontSize: 22,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  statUnit: {
    ...font('500'),
    fontSize: 13,
  },
  shared: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    padding: 14,
    marginTop: 8,
  },
  sharedText: {
    ...font('500'),
    fontSize: 14,
  },
  exercises: {
    gap: 10,
    marginTop: 20,
  },
  exerciseCard: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  exerciseName: {
    ...font('600'),
    fontSize: 17,
  },
  exerciseMuscle: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  setNumber: {
    ...font('600'),
    width: 20,
    fontSize: 14,
  },
  setValue: {
    ...font('500'),
    flex: 1,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  bestBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  bestText: {
    ...font('600'),
    fontSize: 12,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
});
