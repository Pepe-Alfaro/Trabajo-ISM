import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { isApiError } from '@/core/api';
import {
  ActionSheet,
  type ActionSheetOption,
  ConfirmDialog,
  LargeTitle,
  Overline,
  Screen,
  TextAction,
  useToast,
} from '@/core/components';
import { formatRelativeDays, pluralize } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';
import { useWorkoutStore } from '@/features/workout/store';

import {
  acceptFriendRequest,
  deleteFriendRequest,
  getNearbyUsers,
  listFriends,
  removeFriend,
  sendFriendRequest,
} from '../api';
import { useCommunity } from '../CommunityContext';
import { CreateGroupSheet } from '../components/CreateGroupModal';
import { InviteFriendSheet } from '../components/InviteSheets';
import { PersonRow, PillButton } from '../components/PersonRow';
import { RoutinePickerSheet, type RoutineChoice } from '../components/RoutinePickerSheet';
import { PendingInviteCard } from '../components/TrainTogether';
import { listGroups } from '../groupsApi';
import { getCurrentLocationCoords } from '../location';
import type { Friend, GroupListItem, NearbyUser, PartnerCandidate } from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const REFRESH_MS = 20_000;

function toCandidate(person: {
  user_id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
}): PartnerCandidate {
  return {
    user_id: person.user_id,
    username: person.username,
    display_name: person.display_name ?? null,
    avatar_url: person.avatar_url ?? null,
    sessions_together: 0,
    last_trained_at: null,
  };
}

function friendMeta(friend: Friend): string {
  if (friend.activity === 'training') {
    return friend.muscle_group ? `Entrenando · ${friend.muscle_group.name}` : 'Entrenando ahora';
  }
  if (friend.activity === 'visible') return 'En el gimnasio';
  if (friend.sessions_together > 0) {
    const last = friend.last_trained_at
      ? ` · ${formatRelativeDays(new Date(friend.last_trained_at)).toLowerCase()}`
      : '';
    return `${pluralize(friend.sessions_together, 'entreno', 'entrenos')} juntos${last}`;
  }
  return 'Aún no habéis entrenado juntos';
}

export function CommunityScreen(): React.JSX.Element {
  const navigation = useNavigation<NavProp>();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const community = useCommunity();
  const { isVisible, visibilityBusy, toggleVisibility, friendRequests, sentInvite } = community;
  const hasActive = useWorkoutStore((state) => state.workoutId !== null);

  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [nearby, setNearby] = useState<NearbyUser[] | null>(null);
  const [myGroups, setMyGroups] = useState<GroupListItem[] | null>(null);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pickFriendOpen, setPickFriendOpen] = useState(false);
  const [trainFriend, setTrainFriend] = useState<PartnerCandidate | null>(null);
  const [menuFriend, setMenuFriend] = useState<Friend | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Friend | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const loadFriends = useCallback(async () => {
    try {
      setFriends(await listFriends());
    } catch {
      setFriends((prev) => prev ?? []);
    }
  }, []);

  const loadNearby = useCallback(async () => {
    if (!isVisible) {
      setNearby(null);
      return;
    }
    try {
      const coords = await getCurrentLocationCoords({ allowCached: true });
      setNearby(await getNearbyUsers(coords.lat, coords.lon));
    } catch (err) {
      if (isApiError(err) && err.code === 'MUST_BE_VISIBLE') setNearby(null);
      else setNearby((prev) => prev ?? []);
    }
  }, [isVisible]);

  const loadGroups = useCallback(async () => {
    try {
      const res = await listGroups('mine', undefined, 20, 0);
      setMyGroups(res.items);
    } catch {
      setMyGroups((prev) => prev ?? []);
    }
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([
      loadFriends(),
      loadNearby(),
      loadGroups(),
      community.reloadFriendRequests(),
    ]);
  }, [community, loadFriends, loadGroups, loadNearby]);

  const loadAllRef = useRef(loadAll);
  loadAllRef.current = loadAll;

  useFocusEffect(
    useCallback(() => {
      void loadAllRef.current();
      const intervalId = setInterval(() => void loadAllRef.current(), REFRESH_MS);
      return () => clearInterval(intervalId);
    }, []),
  );

  useEffect(() => {
    void loadNearby();
  }, [loadNearby]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  };

  const withBusy = async (id: string, action: () => Promise<void>) => {
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      await action();
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const startTraining = (candidate: PartnerCandidate) => {
    if (sentInvite) {
      showToast({ message: `Ya estás esperando a @${sentInvite.to.username}`, type: 'info' });
      return;
    }
    if (hasActive) {
      void community.inviteFriend(candidate);
      return;
    }
    setTrainFriend(candidate);
  };

  const handleRoutineChoice = (choice: RoutineChoice) => {
    const friend = trainFriend;
    setTrainFriend(null);
    if (!friend) return;
    if (choice.kind === 'new') {
      navigation.navigate('RoutineEditor', { trainWith: friend });
      return;
    }
    void community.trainTogether(friend, choice.kind === 'routine' ? choice.id : null);
  };

  const addFriend = (person: NearbyUser) =>
    withBusy(person.user_id, async () => {
      try {
        const result = await sendFriendRequest(person.user_id);
        setNearby(
          (prev) =>
            prev?.map((p) =>
              p.user_id === person.user_id ? { ...p, friend_relation: result.relation } : p,
            ) ?? null,
        );
        showToast({
          message:
            result.relation === 'friend'
              ? `Ahora @${person.username} y tú sois amigos`
              : `Solicitud enviada a @${person.username}`,
          type: 'success',
        });
        if (result.relation === 'friend') void loadFriends();
      } catch {
        showToast({ message: 'No se pudo enviar la solicitud', type: 'error' });
      }
    });

  const respondRequest = (requestId: string, accept: boolean) =>
    withBusy(requestId, async () => {
      try {
        if (accept) await acceptFriendRequest(requestId);
        else await deleteFriendRequest(requestId);
        await Promise.all([community.reloadFriendRequests(), loadFriends(), loadNearby()]);
      } catch {
        showToast({ message: 'No se pudo responder a la solicitud', type: 'error' });
      }
    });

  const confirmRemove = async () => {
    const target = removeTarget;
    setRemoveTarget(null);
    if (!target) return;
    try {
      await removeFriend(target.user_id);
      setFriends((prev) => prev?.filter((f) => f.user_id !== target.user_id) ?? null);
    } catch {
      showToast({ message: 'No se pudo eliminar', type: 'error' });
    }
  };

  const menuOptions: ActionSheetOption[] = menuFriend
    ? [
        {
          label: 'Entrenar juntos',
          icon: 'barbell-outline',
          tone: 'primary',
          onPress: () => {
            const friend = menuFriend;
            setMenuFriend(null);
            startTraining(toCandidate(friend));
          },
        },
        {
          label: 'Eliminar de amigos',
          icon: 'person-remove-outline',
          tone: 'danger',
          onPress: () => {
            setRemoveTarget(menuFriend);
            setMenuFriend(null);
          },
        },
      ]
    : [];

  const received = friendRequests.received;
  const friendIds = new Set(friends?.map((f) => f.user_id));

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.textMuted}
          />
        }
      >
        <LargeTitle
          title="Comunidad"
          right={
            <Pressable
              onPress={() => navigation.navigate('AddFriends')}
              accessibilityRole="button"
              accessibilityLabel="Añadir amigos"
              hitSlop={8}
              style={({ pressed }) => [
                styles.addButton,
                { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.94 : 1 }] },
              ]}
            >
              <Ionicons name="person-add" size={20} color={colors.text} />
            </Pressable>
          }
        />

        <Pressable
          onPress={() => void toggleVisibility()}
          disabled={visibilityBusy}
          accessibilityRole="switch"
          accessibilityState={{ checked: isVisible }}
          accessibilityLabel="Visible en el gimnasio"
          style={({ pressed }) => [
            styles.hero,
            {
              backgroundColor: isVisible ? colors.primary : colors.surface,
              transform: [{ scale: pressed ? 0.985 : 1 }],
            },
          ]}
        >
          <View style={styles.heroTop}>
            <VisibilityPulse active={isVisible} />
            <View style={styles.heroText}>
              <Text
                style={[styles.heroTitle, { color: isVisible ? colors.primaryText : colors.text }]}
              >
                {isVisible ? 'Eres visible' : 'No eres visible'}
              </Text>
              <Text
                style={[
                  styles.heroBody,
                  { color: isVisible ? colors.primaryText : colors.textSecondary },
                ]}
              >
                {isVisible
                  ? 'La gente de tu gimnasio puede verte e invitarte a entrenar.'
                  : 'Hazte visible para ver quién entrena cerca y que te puedan invitar.'}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.heroButton,
              { backgroundColor: isVisible ? 'rgba(0,0,0,0.12)' : colors.primary },
            ]}
          >
            {visibilityBusy ? (
              <ActivityIndicator color={colors.primaryText} />
            ) : (
              <Text style={[styles.heroButtonText, { color: colors.primaryText }]}>
                {isVisible ? 'Dejar de ser visible' : 'Hacerme visible'}
              </Text>
            )}
          </View>
        </Pressable>

        <PendingInviteCard />

        <Pressable
          onPress={() => setPickFriendOpen(true)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.trainCard,
            { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.985 : 1 }] },
          ]}
        >
          <View style={[styles.trainIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="people" size={22} color={colors.primaryStrong} />
          </View>
          <View style={styles.trainText}>
            <Text style={[styles.trainTitle, { color: colors.text }]}>Entrenar juntos</Text>
            <Text style={[styles.trainBody, { color: colors.textSecondary }]}>
              {hasActive
                ? 'Invita a un amigo a tu entreno de ahora.'
                : 'Elige un amigo y una rutina. A los dos os saldrá el mismo entreno.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </Pressable>

        {received.length > 0 ? (
          <>
            <Overline style={styles.section}>Solicitudes de amistad · {received.length}</Overline>
            <View style={[styles.group, { backgroundColor: colors.surface }]}>
              {received.map((request, index) => (
                <PersonRow
                  key={request.id}
                  first={index === 0}
                  name={request.user.display_name}
                  username={request.user.username}
                  avatarUrl={request.user.avatar_url}
                  meta="Quiere ser tu amigo"
                  right={
                    <View style={styles.actions}>
                      <Pressable
                        onPress={() => void respondRequest(request.id, false)}
                        disabled={busyIds.has(request.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Rechazar a ${request.user.username}`}
                        hitSlop={6}
                        style={[styles.iconAction, { backgroundColor: colors.surfaceStrong }]}
                      >
                        <Ionicons name="close" size={18} color={colors.text} />
                      </Pressable>
                      <PillButton
                        label="Aceptar"
                        disabled={busyIds.has(request.id)}
                        onPress={() => void respondRequest(request.id, true)}
                      />
                    </View>
                  }
                />
              ))}
            </View>
          </>
        ) : null}

        <View style={styles.sectionHeader}>
          <Overline>
            Grupos{myGroups && myGroups.length > 0 ? ` · ${myGroups.length}` : ''}
          </Overline>
          <View style={styles.sectionActions}>
            <TextAction
              label="Explorar"
              tone="muted"
              onPress={() => navigation.navigate('GroupsExplore')}
            />
            <TextAction
              label="Crear"
              tone="primary"
              onPress={() => setCreateGroupOpen(true)}
            />
          </View>
        </View>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {myGroups === null ? (
            <ActivityIndicator color={colors.textMuted} style={styles.loader} />
          ) : myGroups.length === 0 ? (
            <View style={styles.emptyFriends}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                Entrena con tu grupo
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                Crea un grupo o únete con un código para ver qué entrenamientos termina cada uno y
                seguir el ranking semanal.
              </Text>
              <View style={styles.actions}>
                <PillButton label="Crear grupo" onPress={() => setCreateGroupOpen(true)} />
                <PillButton
                  label="Explorar / Unirse"
                  tone="neutral"
                  onPress={() => navigation.navigate('GroupsExplore')}
                />
              </View>
            </View>
          ) : (
            myGroups.map((grp, index) => (
              <Pressable
                key={grp.id}
                onPress={() => navigation.navigate('GroupDetail', { groupId: grp.id })}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.groupRow,
                  {
                    borderTopColor: colors.border,
                    borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                    backgroundColor: pressed ? colors.surfaceVariant : 'transparent',
                  },
                ]}
              >
                <View style={[styles.groupBadgeIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons
                    name={grp.is_public ? 'people' : 'lock-closed'}
                    size={19}
                    color={colors.primaryStrong}
                  />
                </View>
                <View style={styles.groupRowText}>
                  <Text style={[styles.groupRowTitle, { color: colors.text }]} numberOfLines={1}>
                    {grp.name}
                  </Text>
                  <Text style={[styles.groupRowMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                    {pluralize(grp.member_count, 'miembro', 'miembros')}
                    {grp.is_public ? ' · Público' : ' · Privado'}
                    {grp.my_role === 'admin' ? ' · Admin' : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
              </Pressable>
            ))
          )}
        </View>

        <Overline style={styles.section}>
          Cerca de ti{nearby && nearby.length > 0 ? ` · ${nearby.length}` : ''}
        </Overline>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {!isVisible ? (
            <Hint
              icon="radio-outline"
              text="Hazte visible para ver quién está entrenando en tu gimnasio."
            />
          ) : nearby === null ? (
            <ActivityIndicator color={colors.textMuted} style={styles.loader} />
          ) : nearby.length === 0 ? (
            <Hint icon="search-outline" text="No hay nadie visible cerca ahora mismo." />
          ) : (
            nearby.map((person, index) => {
              const relation = friendIds.has(person.user_id)
                ? 'friend'
                : (person.friend_relation ?? 'none');
              return (
                <PersonRow
                  key={person.user_id}
                  first={index === 0}
                  name={person.display_name ?? null}
                  username={person.username}
                  avatarUrl={person.avatar_url}
                  status={person.training ? 'training' : 'visible'}
                  meta={[
                    person.training
                      ? person.muscle_group
                        ? `Entrenando · ${person.muscle_group.name}`
                        : 'Entrenando'
                      : 'En el gimnasio',
                    person.distance_label,
                  ].join(' · ')}
                  right={
                    <View style={styles.actions}>
                      {relation === 'none' || relation === 'received' ? (
                        <Pressable
                          onPress={() => void addFriend(person)}
                          disabled={busyIds.has(person.user_id)}
                          accessibilityRole="button"
                          accessibilityLabel={
                            relation === 'received'
                              ? `Aceptar a ${person.username}`
                              : `Añadir a ${person.username}`
                          }
                          hitSlop={6}
                          style={[styles.iconAction, { backgroundColor: colors.surfaceStrong }]}
                        >
                          <Ionicons
                            name={relation === 'received' ? 'checkmark' : 'person-add-outline'}
                            size={17}
                            color={colors.text}
                          />
                        </Pressable>
                      ) : relation === 'sent' ? (
                        <Ionicons name="time-outline" size={18} color={colors.textMuted} />
                      ) : null}
                      {person.accepts_requests ? (
                        <PillButton
                          label="Entrenar"
                          onPress={() => startTraining(toCandidate(person))}
                        />
                      ) : null}
                    </View>
                  }
                />
              );
            })
          )}
        </View>

        <Overline style={styles.section}>
          Amigos{friends && friends.length > 0 ? ` · ${friends.length}` : ''}
        </Overline>
        <View style={[styles.group, { backgroundColor: colors.surface }]}>
          {friends === null ? (
            <ActivityIndicator color={colors.textMuted} style={styles.loader} />
          ) : friends.length === 0 ? (
            <View style={styles.emptyFriends}>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Aún no tienes amigos</Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                Añade a la gente con la que entrenas para invitarles en un toque.
              </Text>
              <PillButton label="Buscar amigos" onPress={() => navigation.navigate('AddFriends')} />
            </View>
          ) : (
            friends.map((friend, index) => (
              <PersonRow
                key={friend.user_id}
                first={index === 0}
                name={friend.display_name}
                username={friend.username}
                avatarUrl={friend.avatar_url}
                status={friend.activity}
                meta={friendMeta(friend)}
                onPress={() => setMenuFriend(friend)}
                right={
                  <PillButton label="Entrenar" onPress={() => startTraining(toCandidate(friend))} />
                }
              />
            ))
          )}
        </View>
      </ScrollView>

      <CreateGroupSheet
        visible={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        onCreated={(created) => {
          setCreateGroupOpen(false);
          void loadGroups();
          navigation.navigate('GroupDetail', { groupId: created.id });
        }}
      />
      <InviteFriendSheet
        visible={pickFriendOpen}
        routineName={null}
        subtitle={
          hasActive
            ? 'Se unirá a tu entreno de ahora y veréis el progreso del otro.'
            : 'Después eliges la rutina. A los dos os saldrá la misma.'
        }
        actionLabel={hasActive ? 'Invitar' : 'Elegir'}
        onClose={() => setPickFriendOpen(false)}
        onSelect={(candidate) => {
          setPickFriendOpen(false);
          startTraining(candidate);
        }}
      />
      <RoutinePickerSheet
        friend={trainFriend}
        onPick={handleRoutineChoice}
        onClose={() => setTrainFriend(null)}
      />
      <ActionSheet
        visible={menuFriend !== null}
        title={menuFriend ? (menuFriend.display_name ?? `@${menuFriend.username}`) : undefined}
        options={menuOptions}
        onClose={() => setMenuFriend(null)}
      />
      <ConfirmDialog
        visible={removeTarget !== null}
        title="Eliminar amigo"
        message={
          removeTarget ? `@${removeTarget.username} dejará de estar en tu lista de amigos.` : ''
        }
        confirmText="Eliminar"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </Screen>
  );
}

function Hint({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.hint}>
      <Ionicons name={icon} size={20} color={colors.textMuted} />
      <Text style={[styles.hintText, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

function VisibilityPulse({ active }: { active: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.35, duration: 900, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, scale]);

  return (
    <View style={styles.pulseWrap}>
      {active ? (
        <Animated.View
          style={[styles.pulseRing, { backgroundColor: 'rgba(0,0,0,0.12)', transform: [{ scale }] }]}
        />
      ) : null}
      <View
        style={[
          styles.pulseCore,
          { backgroundColor: active ? 'rgba(0,0,0,0.16)' : colors.surfaceStrong },
        ]}
      >
        <Ionicons
          name={active ? 'radio' : 'radio-outline'}
          size={26}
          color={active ? colors.primaryText : colors.text}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 12,
    padding: 18,
    borderRadius: 24,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroText: {
    flex: 1,
  },
  heroTitle: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.4,
  },
  heroBody: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 19,
    marginTop: 4,
  },
  heroButton: {
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroButtonText: {
    ...font('700'),
    fontSize: 16,
  },
  pulseWrap: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  pulseCore: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trainCard: {
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  trainIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trainText: {
    flex: 1,
  },
  trainTitle: {
    ...font('600'),
    fontSize: 17,
  },
  trainBody: {
    ...font('400'),
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  section: {
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 8,
  },
  sectionHeader: {
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  group: {
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: 'hidden',
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  groupBadgeIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupRowText: {
    flex: 1,
    gap: 2,
  },
  groupRowTitle: {
    ...font('600'),
    fontSize: 16,
  },
  groupRowMeta: {
    ...font('400'),
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconAction: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loader: {
    paddingVertical: 24,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
  },
  hintText: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 19,
    flex: 1,
  },
  emptyFriends: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 22,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    ...font('600'),
    fontSize: 16,
  },
  emptyBody: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 8,
  },
});
