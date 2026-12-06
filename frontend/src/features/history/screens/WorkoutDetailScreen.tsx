import { Ionicons } from '@expo/vector-icons';
import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ApiError } from '@/core/api';
import { ErrorState, LoadingView, Screen, useToast } from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { getWorkoutDetail } from '../api';
import type { WorkoutDetail } from '../types';
import { formatDateTimeEs, formatDurationHMM } from '../utils';

type WorkoutDetailRouteProp = RouteProp<RootStackParamList, 'WorkoutDetail'>;
type WorkoutDetailNavProp = NativeStackNavigationProp<RootStackParamList, 'WorkoutDetail'>;

function isNotFoundError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    (err as ApiError).status === 404
  );
}

export function WorkoutDetailScreen(): React.JSX.Element {
  const route = useRoute<WorkoutDetailRouteProp>();
  const navigation = useNavigation<WorkoutDetailNavProp>();
  const { workoutId } = route.params;

  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getWorkoutDetail(workoutId);
      setDetail(data);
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
    loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <Screen>
        <LoadingView message="Cargando entrenamiento..." />
      </Screen>
    );
  }

  if (error || !detail) {
    return (
      <Screen>
        <ErrorState message={error ?? 'No se encontró el entrenamiento'} onRetry={loadDetail} />
      </Screen>
    );
  }

  const { date, time } = formatDateTimeEs(detail.started_at);
  const sortedExercises = [...detail.exercises].sort((a, b) => a.position - b.position);

  const sharedLabel = detail.shared_with
    ? detail.shared_with.user_id === null
      ? 'Usuario eliminado'
      : `Entrenado con @${detail.shared_with.username}`
    : null;

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.md,
          paddingBottom: spacing.xl,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header summary card */}
        <View
          style={[
            styles.headerCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: borderRadius.md,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]}>
            {detail.routine_name ?? 'Entrenamiento libre'}
          </Text>

          <View style={[styles.metaRow, { marginTop: spacing.sm }]}>
            <View style={styles.metaItem}>
              <Ionicons name="calendar-outline" size={15} color={colors.textSecondary} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>{date}</Text>
            </View>
            {time ? (
              <View style={styles.metaItem}>
                <Ionicons name="sunny-outline" size={15} color={colors.textSecondary} />
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>{time}</Text>
              </View>
            ) : null}
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                {formatDurationHMM(detail.duration_seconds)}
              </Text>
            </View>
          </View>

          {sharedLabel && (
            <View
              style={[
                styles.sharedBanner,
                {
                  backgroundColor: `${colors.primary}15`,
                  borderRadius: borderRadius.sm,
                  marginTop: spacing.sm,
                },
              ]}
            >
              <Ionicons name="people-outline" size={16} color={colors.primary} />
              <Text style={[styles.sharedText, { color: colors.primary }]}>{sharedLabel}</Text>
            </View>
          )}
        </View>

        {/* Exercises & sets */}
        {sortedExercises.map((exBlock) => (
          <View
            key={`${exBlock.position}-${exBlock.exercise.id}`}
            style={[
              styles.exerciseCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.md,
              },
            ]}
          >
            <Pressable
              onPress={() =>
                navigation.navigate('ExerciseProgress', {
                  exerciseId: exBlock.exercise.id,
                  exerciseName: exBlock.exercise.name,
                })
              }
              style={({ pressed }) => [styles.exerciseHeader, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.exerciseTitleWrap}>
                <Text style={[styles.exerciseName, { color: colors.primary }]}>
                  {exBlock.exercise.name}
                </Text>
                <Text style={[styles.exerciseMuscle, { color: colors.textSecondary }]}>
                  {exBlock.exercise.muscle_group.name}
                </Text>
              </View>
              <Ionicons name="trending-up-outline" size={18} color={colors.primary} />
            </Pressable>

            {/* Sets table */}
            <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.colHeader, styles.colSet, { color: colors.textMuted }]}>
                Serie
              </Text>
              <Text style={[styles.colHeader, styles.colWeight, { color: colors.textMuted }]}>
                Peso
              </Text>
              <Text style={[styles.colHeader, styles.colReps, { color: colors.textMuted }]}>
                Reps
              </Text>
              <Text style={[styles.colHeader, styles.colDone, { color: colors.textMuted }]}>
                Estado
              </Text>
            </View>

            {exBlock.sets.map((setItem) => (
              <View
                key={setItem.set_number}
                style={[styles.tableRow, { borderBottomColor: colors.border }]}
              >
                <Text style={[styles.cellText, styles.colSet, { color: colors.textSecondary }]}>
                  {setItem.set_number}
                </Text>
                <Text style={[styles.cellText, styles.colWeight, { color: colors.text }]}>
                  {setItem.weight_kg} kg
                </Text>
                <Text style={[styles.cellText, styles.colReps, { color: colors.text }]}>
                  {setItem.reps}
                </Text>
                <View style={styles.colDone}>
                  <Ionicons
                    name={setItem.completed ? 'checkmark-circle' : 'ellipse-outline'}
                    size={18}
                    color={setItem.completed ? colors.success : colors.textMuted}
                  />
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerCard: {
    borderWidth: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '500',
  },
  sharedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sharedText: {
    fontSize: 13,
    fontWeight: '700',
  },
  exerciseCard: {
    borderWidth: 1,
    gap: 8,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  exerciseTitleWrap: {
    flex: 1,
    gap: 2,
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '700',
  },
  exerciseMuscle: {
    fontSize: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingVertical: 6,
    marginTop: 4,
  },
  colHeader: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
  cellText: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  colSet: {
    width: 48,
    textAlign: 'center',
  },
  colWeight: {
    flex: 1,
    textAlign: 'center',
  },
  colReps: {
    flex: 1,
    textAlign: 'center',
  },
  colDone: {
    width: 56,
    alignItems: 'center',
    textAlign: 'center',
  },
});

