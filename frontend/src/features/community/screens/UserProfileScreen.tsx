import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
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
  UserAvatar,
  useToast,
} from '@/core/components';
import { formatWeight } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { acceptFriendRequest, removeFriend, sendFriendRequest } from '../api';
import { useCommunity } from '../CommunityContext';
import { WorkoutCard } from '../components/WorkoutCard';
import { getPersonProfile, listPersonWorkouts } from '../peopleApi';
import { personName } from '../personName';
import type { GroupFeedWorkout, PersonProfile } from '../types';

const PAGE_SIZE = 10;

export function UserProfileScreen(): React.JSX.Element {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { userId } = useRoute<RouteProp<RootStackParamList, 'UserProfile'>>().params;
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { reloadFriendRequests } = useCommunity();

  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [workouts, setWorkouts] = useState<GroupFeedWorkout[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [removeConfirm, setRemoveConfirm] = useState(false);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const [nextProfile, page] = await Promise.all([
        getPersonProfile(userId),
        listPersonWorkouts(userId, PAGE_SIZE, 0),
      ]);
      if (request !== requestRef.current) return;
      setProfile(nextProfile);
      setWorkouts(page.items);
      setTotal(page.total);
      setError(null);
    } catch (err) {
      if (request !== requestRef.current) return;
      if (isApiError(err) && err.status === 404) setProfile(null);
      setError(isApiError(err) ? err.message : 'No se pudo cargar el perfil');
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const loadMore = async () => {
    const request = requestRef.current;
    setLoadingMore(true);
    try {
      const page = await listPersonWorkouts(userId, PAGE_SIZE, workouts.length);
      if (request !== requestRef.current) return;
      const known = new Set(workouts.map((item) => item.workout_id));
      setWorkouts([...workouts, ...page.items.filter((item) => !known.has(item.workout_id))]);
      setTotal(page.total);
    } catch {
      showToast({ message: 'No se pudieron cargar más entrenos', type: 'error' });
    } finally {
      setLoadingMore(false);
    }
  };

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await Promise.all([load(), reloadFriendRequests()]);
    } catch (err) {
      showToast({
        message: isApiError(err) ? err.message : 'No se pudo completar la acción',
        type: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    setRemoveConfirm(false);
    setBusy(true);
    try {
      await removeFriend(userId);
      navigation.goBack();
    } catch {
      showToast({ message: 'No se pudo eliminar', type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (!profile) {
    return (
      <Screen>
        <NavBar onBack={() => navigation.goBack()} />
        {error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : (
          <LoadingView message="Cargando perfil..." />
        )}
      </Screen>
    );
  }

  const { user, relation, request_id: requestId } = profile;

  return (
    <Screen>
      <NavBar
        onBack={() => navigation.goBack()}
        right={
          relation === 'friend' ? (
            <IconButton
              icon="ellipsis-horizontal"
              accessibilityLabel="Opciones"
              onPress={() => setMenuOpen(true)}
            />
          ) : undefined
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
            tintColor={colors.textMuted}
          />
        }
      >
        <View style={styles.header}>
          <UserAvatar name={user.display_name || user.username} url={user.avatar_url} size={96} />
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {personName(user)}
          </Text>
          {user.display_name ? (
            <Text style={[styles.username, { color: colors.textSecondary }]}>@{user.username}</Text>
          ) : null}
        </View>

        {relation === 'none' ? (
          <Button
            title="Añadir amigo"
            loading={busy}
            onPress={() => void run(() => sendFriendRequest(userId))}
          />
        ) : relation === 'sent' ? (
          <Button title="Solicitud enviada" variant="secondary" disabled onPress={() => undefined} />
        ) : relation === 'received' && requestId ? (
          <Button
            title="Aceptar solicitud"
            loading={busy}
            onPress={() => void run(() => acceptFriendRequest(requestId))}
          />
        ) : null}

        {profile.workouts_visible ? (
          <>
            <View style={styles.stats}>
              <Stat value={profile.workouts_this_week} label="Esta semana" />
              <Stat value={profile.workouts_total} label="Entrenos" />
            </View>

            {profile.best_lifts.length > 0 ? (
              <>
                <Overline style={styles.section}>Mejores marcas</Overline>
                <View style={[styles.card, { backgroundColor: colors.surface }]}>
                  {profile.best_lifts.map((lift, index) => (
                    <View
                      key={lift.exercise_id}
                      style={[
                        styles.lift,
                        {
                          borderTopColor: colors.border,
                          borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                        },
                      ]}
                    >
                      <View style={styles.liftMain}>
                        <Text style={[styles.liftName, { color: colors.text }]} numberOfLines={1}>
                          {lift.name}
                        </Text>
                        <Text style={[styles.liftMuscle, { color: colors.textMuted }]}>
                          {lift.muscle_group.name}
                        </Text>
                      </View>
                      <Text style={[styles.liftValue, { color: colors.text }]}>
                        {formatWeight(lift.weight_kg)} kg × {lift.reps}
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            <Overline style={styles.section}>Entrenos</Overline>
            {workouts.length === 0 ? (
              <View style={[styles.card, styles.empty, { backgroundColor: colors.surface }]}>
                <Ionicons name="barbell-outline" size={28} color={colors.textMuted} />
                <Text style={[styles.emptyText, { color: colors.text }]}>Aún no hay entrenos</Text>
              </View>
            ) : (
              <View style={styles.workouts}>
                {workouts.map((workout) => (
                  <WorkoutCard key={workout.workout_id} workout={workout} />
                ))}
                {workouts.length < total ? (
                  <Button
                    title="Cargar más"
                    variant="secondary"
                    size="md"
                    loading={loadingMore}
                    onPress={() => void loadMore()}
                  />
                ) : null}
              </View>
            )}
          </>
        ) : (
          <View
            style={[styles.card, styles.empty, styles.hidden, { backgroundColor: colors.surface }]}
          >
            <Ionicons name="lock-closed-outline" size={28} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.text }]}>No comparte sus entrenos</Text>
          </View>
        )}
      </ScrollView>

      <ActionSheet
        visible={menuOpen}
        options={[
          {
            label: 'Eliminar de amigos',
            icon: 'person-remove-outline',
            tone: 'danger',
            onPress: () => setRemoveConfirm(true),
          },
        ]}
        onClose={() => setMenuOpen(false)}
      />
      <ConfirmDialog
        visible={removeConfirm}
        title="Eliminar de amigos"
        message={`@${user.username} dejará de estar en tu lista de amigos.`}
        confirmText="Eliminar"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoveConfirm(false)}
      />
    </Screen>
  );
}

function Stat({ value, label }: { value: number; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[styles.stat, { backgroundColor: colors.surface }]}
    >
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingBottom: 48,
  },
  header: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  name: {
    ...font('700'),
    fontSize: 24,
    textAlign: 'center',
    marginTop: 12,
  },
  username: {
    ...font('400'),
    fontSize: 15,
    marginTop: 2,
  },
  stats: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  stat: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
  },
  statValue: {
    ...font('700'),
    fontSize: 28,
  },
  statLabel: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  section: {
    marginTop: 24,
    marginBottom: 10,
  },
  card: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  lift: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  liftMain: {
    flex: 1,
  },
  liftName: {
    ...font('600'),
    fontSize: 15,
  },
  liftMuscle: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  liftValue: {
    ...font('600'),
    fontSize: 15,
  },
  workouts: {
    gap: 12,
  },
  empty: {
    alignItems: 'center',
    gap: 8,
    padding: 28,
  },
  hidden: {
    marginTop: 12,
  },
  emptyText: {
    ...font('600'),
    fontSize: 16,
    textAlign: 'center',
  },
});
