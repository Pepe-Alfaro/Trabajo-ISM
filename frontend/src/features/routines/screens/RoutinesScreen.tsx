import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingView,
  Screen,
  useToast,
} from '@/core/components';
import type { MainTabParamList, RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';
import { startWorkout } from '@/features/workout';

import { deleteRoutine, listRoutines } from '../api';
import type { RoutineSummary } from '../types';

type RoutinesNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Routines'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function RoutinesScreen(): React.JSX.Element {
  const navigation = useNavigation<RoutinesNavProp>();
  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const [routines, setRoutines] = useState<RoutineSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startingEmptyWorkout, setStartingEmptyWorkout] = useState(false);

  const [menuRoutine, setMenuRoutine] = useState<RoutineSummary | null>(null);
  const [routineToDelete, setRoutineToDelete] = useState<RoutineSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadRoutines = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await listRoutines();
      setRoutines(data);
    } catch {
      setError('No se pudieron cargar tus rutinas. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRoutines(false);
    }, [loadRoutines]),
  );

  const handleStartEmptyWorkout = async () => {
    if (startingEmptyWorkout) return;
    setStartingEmptyWorkout(true);
    try {
      await startWorkout(null);
    } catch {
      showToast({
        message: 'No se pudo iniciar el entrenamiento libre',
        type: 'error',
      });
    } finally {
      setStartingEmptyWorkout(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!routineToDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteRoutine(routineToDelete.id);
      setRoutines((prev) => prev.filter((r) => r.id !== routineToDelete.id));
      showToast({ message: 'Rutina eliminada', type: 'success' });
      setRoutineToDelete(null);
    } catch {
      showToast({ message: 'No se pudo eliminar la rutina', type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const renderRoutineCard = ({ item }: { item: RoutineSummary }) => {
    const exerciseLabel =
      item.exercise_count === 1 ? '1 ejercicio' : `${item.exercise_count} ejercicios`;

    return (
      <Pressable
        onPress={() => navigation.navigate('RoutineDetail', { routineId: item.id })}
        onLongPress={() => setMenuRoutine(item)}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: borderRadius.md,
            padding: spacing.md,
            marginBottom: spacing.sm,
            opacity: pressed ? 0.9 : 1,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleWrap}>
            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
              {exerciseLabel}
            </Text>
          </View>

          <Pressable
            onPress={() => setMenuRoutine(item)}
            hitSlop={10}
            style={styles.moreButton}
            accessibilityLabel={`Opciones para ${item.name}`}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        {item.muscle_groups.length > 0 && (
          <View style={[styles.chipsRow, { marginTop: spacing.sm, gap: spacing.xs }]}>
            {item.muscle_groups.map((mg) => (
              <View
                key={mg}
                style={[
                  styles.muscleChip,
                  {
                    backgroundColor: colors.chipBackground,
                    borderRadius: borderRadius.full,
                  },
                ]}
              >
                <Text style={[styles.muscleChipText, { color: colors.chipText }]}>{mg}</Text>
              </View>
            ))}
          </View>
        )}
      </Pressable>
    );
  };

  if (loading && routines.length === 0) {
    return (
      <Screen>
        <LoadingView message="Cargando rutinas..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={[styles.container, { paddingHorizontal: spacing.md }]}>
        {/* Header actions */}
        <View style={[styles.header, { paddingVertical: spacing.md, gap: spacing.sm }]}>
          <View style={styles.headerTopRow}>
            <Text style={[styles.screenTitle, { color: colors.text }]}>Rutinas</Text>
            <Button
              title="+ Crear rutina"
              onPress={() => navigation.navigate('RoutineEditor', {})}
              style={styles.createButton}
            />
          </View>

          <Button
            title="Entrenamiento vacío"
            variant="secondary"
            loading={startingEmptyWorkout}
            onPress={handleStartEmptyWorkout}
            icon={<Ionicons name="flash-outline" size={18} color={colors.text} />}
          />
        </View>

        {error ? (
          <ErrorState message={error} onRetry={() => loadRoutines(false)} />
        ) : routines.length === 0 ? (
          <EmptyState
            icon="clipboard-outline"
            title="Sin rutinas"
            message="Crea tu primera rutina"
            actionLabel="+ Crear rutina"
            onAction={() => navigation.navigate('RoutineEditor', {})}
          />
        ) : (
          <FlatList
            data={routines}
            keyExtractor={(item) => item.id}
            renderItem={renderRoutineCard}
            contentContainerStyle={{ paddingBottom: spacing.xl }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadRoutines(true)}
                tintColor={colors.primary}
              />
            }
          />
        )}
      </View>

      {/* Card options modal */}
      <Modal
        visible={menuRoutine !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuRoutine(null)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuRoutine(null)}>
          <View
            style={[
              styles.menuCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.sm,
              },
            ]}
          >
            <Text
              style={[styles.menuTitle, { color: colors.textSecondary, padding: spacing.sm }]}
              numberOfLines={1}
            >
              {menuRoutine?.name}
            </Text>

            <Pressable
              onPress={() => {
                const target = menuRoutine;
                setMenuRoutine(null);
                if (target) {
                  navigation.navigate('RoutineEditor', { routineId: target.id });
                }
              }}
              style={({ pressed }) => [
                styles.menuOption,
                { borderRadius: borderRadius.sm, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="create-outline" size={20} color={colors.text} />
              <Text style={[styles.menuOptionText, { color: colors.text }]}>Editar</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                const target = menuRoutine;
                setMenuRoutine(null);
                if (target) {
                  setRoutineToDelete(target);
                }
              }}
              style={({ pressed }) => [
                styles.menuOption,
                { borderRadius: borderRadius.sm, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
              <Text style={[styles.menuOptionText, { color: colors.danger }]}>Eliminar</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        visible={routineToDelete !== null}
        title="Eliminar rutina"
        message="No se puede deshacer. Tu historial se conserva."
        confirmText="Eliminar"
        cancelText="Cancelar"
        variant="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setRoutineToDelete(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {},
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: '800',
  },
  createButton: {
    minWidth: 136,
  },
  card: {
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  cardSubtitle: {
    fontSize: 13,
  },
  moreButton: {
    padding: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  muscleChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  muscleChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  menuCard: {
    borderWidth: 1,
  },
  menuTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  menuOptionText: {
    fontSize: 16,
    fontWeight: '600',
  },
});

