import { Ionicons } from '@expo/vector-icons';
import type { RouteProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import {
  ActionSheet,
  Button,
  ConfirmDialog,
  ErrorState,
  IconButton,
  LoadingView,
  NavBar,
  Overline,
  Screen,
  TextAction,
  useToast,
} from '@/core/components';
import { pluralize } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';
import { InviteFriendSheet, type PartnerCandidate, useOptionalCommunity } from '@/features/community';
import { startWorkout, useActiveWorkout } from '@/features/workout';
import { useWorkoutStore } from '@/features/workout/store';

import { deleteRoutine, getRoutine } from '../api';
import type { RoutineDetail, RoutineExercise } from '../types';
import { formatRestSeconds } from '../utils';

type DetailRouteProp = RouteProp<RootStackParamList, 'RoutineDetail'>;
type DetailNavProp = NativeStackNavigationProp<RootStackParamList, 'RoutineDetail'>;

export function RoutineDetailScreen(): React.JSX.Element {
  const route = useRoute<DetailRouteProp>();
  const navigation = useNavigation<DetailNavProp>();
  const { routineId } = route.params;

  const { colors } = useTheme();
  const { hasActive } = useActiveWorkout();
  const [menuVisible, setMenuVisible] = useState(false);
  const { showToast } = useToast();

  const [routine, setRoutine] = useState<RoutineDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [confirmDeleteVisible, setConfirmDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const community = useOptionalCommunity();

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
    if (hasActive) {
      navigation.navigate('ActiveWorkout');
      return;
    }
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

  const handleTrainTogether = async (candidate: PartnerCandidate) => {
    setInviteOpen(false);
    if (starting || !community) return;
    setStarting(true);
    try {
      await startWorkout(routineId);
      const state = useWorkoutStore.getState();
      if (state.workoutId && state.routineId === routineId) {
        await community.inviteFriend(candidate);
      }
    } catch {
      showToast({ message: 'No se pudo iniciar el entrenamiento', type: 'error' });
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

  const renderExercise = ({ item }: { item: RoutineExercise }) => (
    <View style={[styles.exerciseCard, { backgroundColor: colors.surface }]}>
      <Text style={[styles.exerciseName, { color: colors.text }]}>{item.exercise.name}</Text>
      <Text style={[styles.exerciseMuscle, { color: colors.textSecondary }]}>
        {item.exercise.muscle_group.name}
      </Text>
      <View style={styles.statsRow}>
        {[
          { label: 'Series', value: String(item.sets) },
          { label: 'Reps', value: String(item.reps) },
          { label: 'Descanso', value: formatRestSeconds(item.rest_seconds) },
        ].map((stat) => (
          <View key={stat.label} style={[styles.statBox, { backgroundColor: colors.surfaceVariant }]}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{stat.label}</Text>
            <Text style={[styles.statValue, { color: colors.text }]}>{stat.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );

  const header = (
    <NavBar
      onBack={() => navigation.goBack()}
      right={
        routine ? (
          <>
            <TextAction
              label="Editar"
              onPress={() => navigation.navigate('RoutineEditor', { routineId })}
            />
            <IconButton
              icon="ellipsis-horizontal"
              onPress={() => setMenuVisible(true)}
              accessibilityLabel="Más opciones"
              size={44}
            />
          </>
        ) : null
      }
    />
  );

  if (loading && !routine) {
    return (
      <Screen>
        {header}
        <LoadingView message="Cargando rutina..." />
      </Screen>
    );
  }

  if (error || !routine) {
    return (
      <Screen>
        {header}
        <ErrorState message={error ?? 'Rutina no encontrada'} onRetry={loadRoutine} />
      </Screen>
    );
  }

  const exercises = [...routine.exercises].sort((a, b) => a.position - b.position);
  const totalSets = exercises.reduce((acc, ex) => acc + ex.sets, 0);

  return (
    <Screen>
      {header}
      <FlatList
        alwaysBounceVertical={false}
        data={exercises}
        keyExtractor={(item) => item.id}
        renderItem={renderExercise}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              {routine.name}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              {pluralize(exercises.length, 'ejercicio', 'ejercicios')} ·{' '}
              {pluralize(totalSets, 'serie', 'series')}
            </Text>
            <Overline style={styles.sectionLabel}>Ejercicios · {exercises.length}</Overline>
          </View>
        }
      />
      <View style={styles.footer}>
        <Button
          title={hasActive ? 'Volver al entrenamiento' : 'Empezar entrenamiento'}
          loading={starting}
          onPress={handleStartWorkout}
          icon={<Ionicons name="play" size={16} color={colors.primaryText} />}
        />
        {!hasActive && community ? (
          <Button
            title="Entrenar juntos"
            variant="secondary"
            disabled={starting}
            onPress={() => setInviteOpen(true)}
            icon={<Ionicons name="people" size={16} color={colors.text} />}
          />
        ) : null}
      </View>

      <InviteFriendSheet
        visible={inviteOpen}
        routineName={routine?.name ?? null}
        onClose={() => setInviteOpen(false)}
        onSelect={(candidate) => void handleTrainTogether(candidate)}
      />

      <ActionSheet
        visible={menuVisible}
        title={routine.name}
        onClose={() => setMenuVisible(false)}
        options={[
          {
            label: 'Editar rutina',
            icon: 'create-outline',
            onPress: () => navigation.navigate('RoutineEditor', { routineId }),
          },
          {
            label: 'Eliminar rutina',
            icon: 'trash-outline',
            tone: 'danger',
            onPress: () => setConfirmDeleteVisible(true),
          },
        ]}
      />

      <ConfirmDialog
        visible={confirmDeleteVisible}
        title="¿Eliminar rutina?"
        message={`Se eliminará «${routine.name}». Tu historial de entrenos se conserva.`}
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
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  listHeader: {
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  title: {
    ...font('700'),
    fontSize: 28,
    letterSpacing: -0.5,
  },
  subtitle: {
    ...font('500'),
    fontSize: 15,
    marginTop: 6,
  },
  sectionLabel: {
    marginTop: 28,
    marginBottom: 12,
  },
  separator: {
    height: 12,
  },
  exerciseCard: {
    borderRadius: 20,
    padding: 16,
    paddingTop: 18,
  },
  exerciseName: {
    ...font('600'),
    fontSize: 17,
  },
  exerciseMuscle: {
    ...font('400'),
    fontSize: 13,
    marginTop: 3,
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
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
  },
});
