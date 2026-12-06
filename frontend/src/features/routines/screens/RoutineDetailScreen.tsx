import { Ionicons } from '@expo/vector-icons';
import type { RouteProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import {
  Button,
  ConfirmDialog,
  ErrorState,
  LoadingView,
  Screen,
  useToast,
} from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';
import { startWorkout } from '@/features/workout';

import { deleteRoutine, getRoutine } from '../api';
import type { RoutineDetail, RoutineExercise } from '../types';
import { formatRestSeconds } from '../utils';

type DetailRouteProp = RouteProp<RootStackParamList, 'RoutineDetail'>;
type DetailNavProp = NativeStackNavigationProp<RootStackParamList, 'RoutineDetail'>;

export function RoutineDetailScreen(): React.JSX.Element {
  const route = useRoute<DetailRouteProp>();
  const navigation = useNavigation<DetailNavProp>();
  const { routineId } = route.params;

  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const [routine, setRoutine] = useState<RoutineDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadRoutine = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getRoutine(routineId);
      setRoutine(data);
    } catch {
      setError('No se pudo cargar la rutina.');
    } finally {
      setLoading(false);
    }
  }, [routineId]);

  useFocusEffect(
    useCallback(() => {
      loadRoutine();
    }, [loadRoutine]),
  );

  const handleStartWorkout = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await startWorkout(routineId);
    } catch {
      showToast({
        message: 'No se pudo iniciar el entrenamiento',
        type: 'error',
      });
    } finally {
      setStarting(false);
    }
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteRoutine(routineId);
      showToast({ message: 'Rutina eliminada', type: 'success' });
      setConfirmDeleteVisible(false);
      navigation.goBack();
    } catch {
      showToast({ message: 'No se pudo eliminar la rutina', type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const renderExercise = ({ item, index }: { item: RoutineExercise; index: number }) => (
    <View
      style={[
        styles.exerciseRow,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.sm,
        },
      ]}
    >
      <View style={[styles.orderBadge, { backgroundColor: colors.surfaceVariant }]}>
        <Text style={[styles.orderText, { color: colors.textSecondary }]}>{index + 1}</Text>
      </View>

      <View style={styles.exerciseInfo}>
        <Text style={[styles.exerciseName, { color: colors.text }]}>{item.exercise.name}</Text>
        <Text style={[styles.exerciseMuscle, { color: colors.textSecondary }]}>
          {item.exercise.muscle_group.name}
        </Text>
      </View>

      <View style={styles.exerciseMeta}>
        <Text style={[styles.setsRepsText, { color: colors.text }]}>
          {item.sets} × {item.reps}
        </Text>
        <View style={styles.restRow}>
          <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
          <Text style={[styles.restText, { color: colors.textSecondary }]}>
            {formatRestSeconds(item.rest_seconds)}
          </Text>
        </View>
      </View>
    </View>
  );

  if (loading) {
    return (
      <Screen>
        <LoadingView message="Cargando rutina..." />
      </Screen>
    );
  }

  if (error || !routine) {
    return (
      <Screen>
        <ErrorState message={error ?? 'Rutina no encontrada'} onRetry={loadRoutine} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={[styles.container, { paddingHorizontal: spacing.md }]}>
        <FlatList
          data={[...routine.exercises].sort((a, b) => a.position - b.position)}
          keyExtractor={(item) => item.id}
          renderItem={renderExercise}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: spacing.xl }}
          ListHeaderComponent={
            <View style={{ marginBottom: spacing.md, gap: spacing.sm }}>
              <Text style={[styles.title, { color: colors.text }]}>{routine.name}</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {routine.exercises.length === 1
                  ? '1 ejercicio'
                  : `${routine.exercises.length} ejercicios`}
              </Text>

              <Button
                title="Iniciar entrenamiento"
                loading={starting}
                onPress={handleStartWorkout}
                icon={<Ionicons name="play" size={18} color={colors.primaryText} />}
              />

              <View style={[styles.secondaryActions, { gap: spacing.sm }]}>
                <View style={styles.actionHalf}>
                  <Button
                    title="Editar"
                    variant="secondary"
                    onPress={() => navigation.navigate('RoutineEditor', { routineId })}
                    icon={<Ionicons name="create-outline" size={18} color={colors.text} />}
                  />
                </View>
                <View style={styles.actionHalf}>
                  <Button
                    title="Eliminar"
                    variant="danger"
                    onPress={() => setConfirmDeleteVisible(true)}
                    icon={<Ionicons name="trash-outline" size={18} color={colors.dangerText} />}
                  />
                </View>
              </View>

              <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
                Ejercicios
              </Text>
            </View>
          }
        />
      </View>

      <ConfirmDialog
        visible={confirmDeleteVisible}
        title="Eliminar rutina"
        message="No se puede deshacer. Tu historial se conserva."
        confirmText="Eliminar"
        cancelText="Cancelar"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteVisible(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 14,
  },
  secondaryActions: {
    flexDirection: 'row',
  },
  actionHalf: {
    flex: 1,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 8,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  orderBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderText: {
    fontSize: 13,
    fontWeight: '700',
  },
  exerciseInfo: {
    flex: 1,
    gap: 2,
  },
  exerciseName: {
    fontSize: 15,
    fontWeight: '600',
  },
  exerciseMuscle: {
    fontSize: 13,
  },
  exerciseMeta: {
    alignItems: 'flex-end',
    gap: 2,
  },
  setsRepsText: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  restRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  restText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});

