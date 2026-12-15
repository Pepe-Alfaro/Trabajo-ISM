import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import {
  ActionSheet,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LargeTitle,
  LoadingView,
  Screen,
  useToast,
} from '@/core/components';
import { formatRelativeDays, pluralize } from '@/core/format';
import type { MainTabParamList, RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';
import { lastDoneFor, useTrainingOverview } from '@/features/home';
import { startWorkout, useActiveWorkout } from '@/features/workout';

import { deleteRoutine } from '../api';
import type { RoutineSummary } from '../types';

type RoutinesNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Routines'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function RoutinesScreen(): React.JSX.Element {
  const navigation = useNavigation<RoutinesNavProp>();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { hasActive } = useActiveWorkout();
  const { data, loading, refreshing, error, reload } = useTrainingOverview();

  const [startingId, setStartingId] = useState<string | null>(null);
  const [menuRoutine, setMenuRoutine] = useState<RoutineSummary | null>(null);
  const [routineToDelete, setRoutineToDelete] = useState<RoutineSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const routines = data?.routines ?? [];

  const handleStart = async (routine: RoutineSummary) => {
    if (hasActive) {
      navigation.navigate('ActiveWorkout');
      return;
    }
    if (startingId) return;
    setStartingId(routine.id);
    try {
      await startWorkout(routine.id);
    } catch {
      showToast({ message: 'No se pudo empezar el entrenamiento', type: 'error' });
    } finally {
      setStartingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!routineToDelete || deleting) return;
    setDeleting(true);
    try {
      await deleteRoutine(routineToDelete.id);
      showToast({ message: 'Rutina eliminada', type: 'success' });
      setRoutineToDelete(null);
      await reload(false);
    } catch {
      showToast({ message: 'No se pudo eliminar la rutina', type: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const renderRoutineCard = ({ item }: { item: RoutineSummary }) => {
    const lastDone = lastDoneFor(data, item.name);
    const starting = startingId === item.id;
    return (
      <Pressable
        onPress={() => navigation.navigate('RoutineDetail', { routineId: item.id })}
        onLongPress={() => setMenuRoutine(item)}
        accessibilityRole="button"
        accessibilityHint="Mantén pulsado para ver opciones"
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.985 : 1 }] },
        ]}
      >
        <View style={styles.cardText}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
            {pluralize(item.exercise_count, 'ejercicio', 'ejercicios')}
            {' · '}
            {lastDone ? formatRelativeDays(lastDone) : 'Sin hacer aún'}
          </Text>
          {item.muscle_groups.length > 0 ? (
            <Text style={[styles.cardMuscles, { color: colors.textMuted }]} numberOfLines={1}>
              {item.muscle_groups.join(' · ')}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => handleStart(item)}
          accessibilityRole="button"
          accessibilityLabel={`Empezar ${item.name}`}
          disabled={starting}
          hitSlop={6}
          style={({ pressed }) => [
            styles.play,
            {
              backgroundColor: colors.primary,
              opacity: starting ? 0.6 : 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            },
          ]}
        >
          <Ionicons name="play" size={20} color={colors.primaryText} />
        </Pressable>
      </Pressable>
    );
  };

  const body = (() => {
    if (loading && !data) return <LoadingView message="Cargando rutinas..." />;
    if (error && !data) {
      return (
        <ErrorState
          title="Sin conexión"
          message="No hemos podido cargar tus rutinas. Comprueba tu conexión."
          onRetry={() => reload(false)}
        />
      );
    }
    if (routines.length === 0) {
      return (
        <EmptyState
          icon="barbell-outline"
          title="Aún no tienes rutinas"
          message="Crea una con tus ejercicios y series objetivo, o empieza un entreno libre desde Inicio."
        />
      );
    }
    return (
      <FlatList
        data={routines}
        keyExtractor={(item) => item.id}
        renderItem={renderRoutineCard}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => reload(true)}
            tintColor={colors.primary}
          />
        }
      />
    );
  })();

  const empty = !loading && !error && routines.length === 0;

  return (
    <Screen>
      <LargeTitle title="Mis rutinas" />
      <View style={styles.flex}>{body}</View>
      <View style={styles.footer}>
        <Button
          title={empty ? 'Crear primera rutina' : 'Crear rutina'}
          variant={empty ? 'primary' : 'secondary'}
          icon={
            <Ionicons
              name="add"
              size={22}
              color={empty ? colors.primaryText : colors.text}
            />
          }
          onPress={() => navigation.navigate('RoutineEditor', {})}
        />
      </View>

      <ActionSheet
        visible={menuRoutine !== null}
        title={menuRoutine?.name}
        onClose={() => setMenuRoutine(null)}
        options={
          menuRoutine
            ? [
                {
                  label: 'Empezar',
                  icon: 'play',
                  tone: 'primary',
                  onPress: () => handleStart(menuRoutine),
                },
                {
                  label: 'Editar',
                  icon: 'create-outline',
                  onPress: () =>
                    navigation.navigate('RoutineEditor', { routineId: menuRoutine.id }),
                },
                {
                  label: 'Eliminar',
                  icon: 'trash-outline',
                  tone: 'danger',
                  onPress: () => setRoutineToDelete(menuRoutine),
                },
              ]
            : []
        }
      />

      <ConfirmDialog
        visible={routineToDelete !== null}
        title="¿Eliminar rutina?"
        message={`Se eliminará «${routineToDelete?.name ?? ''}». Tu historial de entrenos se conserva.`}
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
  flex: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  separator: {
    height: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    padding: 20,
    gap: 16,
  },
  cardText: {
    flex: 1,
  },
  cardTitle: {
    ...font('600'),
    fontSize: 20,
    letterSpacing: -0.2,
  },
  cardMeta: {
    ...font('500'),
    fontSize: 14,
    marginTop: 6,
  },
  cardMuscles: {
    ...font('400'),
    fontSize: 13,
    marginTop: 6,
  },
  play: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
});
