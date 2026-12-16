import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import {
  ActionSheet,
  type ActionSheetOption,
  Button,
  ConfirmDialog,
  ErrorState,
  IconButton,
  LoadingView,
  NavBar,
  Screen,
  SegmentedControl,
  UserAvatar,
  useToast,
} from '@/core/components';
import {
  formatDayMonth,
  formatMinutes,
  formatNumber,
  formatRelativeDays,
  formatTime,
  formatWeight,
  pluralize,
} from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { GroupChat } from '../components/GroupChat';
import { GroupInviteSheet } from '../components/GroupInviteSheet';
import { LoadError } from '../components/LoadError';
import { PillButton } from '../components/PersonRow';
import { UnreadBadge } from '../components/UnreadBadge';
import {
  deleteGroup,
  getGroupDetail,
  getGroupFeed,
  getGroupWeeklyRanking,
  leaveGroup,
  removeGroupMember,
} from '../groupsApi';
import { useGroupChat } from '../hooks/useGroupChat';
import type {
  GroupDetail,
  GroupFeedWorkout,
  GroupMember,
  GroupWeeklyRanking,
} from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'GroupDetail'>;
type GroupView = 'chat' | 'feed' | 'ranking' | 'members';

const FEED_PAGE_SIZE = 15;

function formatWeekRange(weekStart: string, weekEnd: string, weekOffset: number): string {
  if (weekOffset === 0) return 'Esta semana';
  if (weekOffset === -1) return 'Semana pasada';
  const start = new Date(`${weekStart}T00:00:00`);
  const end = new Date(`${weekEnd}T00:00:00`);
  return `${formatDayMonth(start)} – ${formatDayMonth(end)}`;
}

export function GroupDetailScreen(): React.JSX.Element {
  const navigation = useNavigation<NavProp>();
  const { params } = useRoute<Route>();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { user: currentUser } = useAuth();

  const insets = useSafeAreaInsets();
  const [view, setView] = useState<GroupView>('chat');
  const [draft, setDraft] = useState('');
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [feedItems, setFeedItems] = useState<GroupFeedWorkout[]>([]);
  const [feedTotal, setFeedTotal] = useState(0);
  const [ranking, setRanking] = useState<GroupWeeklyRanking | null>(null);
  const [rankingFailed, setRankingFailed] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);

  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [kickTarget, setKickTarget] = useState<GroupMember | null>(null);
  const feedRequest = useRef(0);
  const rankingRequest = useRef(0);

  const loadGroup = useCallback(async () => {
    const request = ++feedRequest.current;
    try {
      const [detail, feed] = await Promise.all([
        getGroupDetail(params.groupId),
        getGroupFeed(params.groupId, FEED_PAGE_SIZE, 0),
      ]);
      if (request !== feedRequest.current) return;
      setGroup(detail);
      setFeedItems(feed.items);
      setFeedTotal(feed.total);
      setError(null);
    } catch (err) {
      if (request !== feedRequest.current) return;
      if (isApiError(err) && err.status === 404) setGroup(null);
      setError(isApiError(err) ? err.message : 'No se pudo cargar el grupo');
    }
  }, [params.groupId]);

  const chat = useGroupChat({
    groupId: params.groupId,
    userId: currentUser?.id,
    reading: view === 'chat',
    onUnavailable: () => void loadGroup(),
  });

  const loadRanking = useCallback(async () => {
    const request = ++rankingRequest.current;
    setRankingFailed(false);
    try {
      const next = await getGroupWeeklyRanking(params.groupId, weekOffset);
      if (request === rankingRequest.current) setRanking(next);
    } catch {
      if (request === rankingRequest.current) setRankingFailed(true);
    }
  }, [params.groupId, weekOffset]);

  const loadRankingRef = useRef(loadRanking);
  loadRankingRef.current = loadRanking;

  useFocusEffect(
    useCallback(() => {
      void loadGroup();
      void loadRankingRef.current();
    }, [loadGroup]),
  );

  const changeWeek = (next: number) => {
    setRanking(null);
    setWeekOffset(next);
  };

  const shownWeek = useRef(weekOffset);
  useEffect(() => {
    if (shownWeek.current === weekOffset) return;
    shownWeek.current = weekOffset;
    void loadRanking();
  }, [loadRanking, weekOffset]);

  const reload = () => Promise.all([loadGroup(), loadRanking()]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };

  const handleLoadMoreFeed = async () => {
    if (loadingMore || feedItems.length >= feedTotal) return;
    setLoadingMore(true);
    const request = feedRequest.current;
    try {
      const next = await getGroupFeed(params.groupId, FEED_PAGE_SIZE, feedItems.length);
      if (request !== feedRequest.current) return;
      setFeedItems((prev) => {
        const known = new Set(prev.map((item) => item.workout_id));
        return [...prev, ...next.items.filter((item) => !known.has(item.workout_id))];
      });
      setFeedTotal(next.total);
    } catch {
      showToast({ message: 'No se pudieron cargar más entrenos', type: 'error' });
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLeave = async () => {
    setLeaveConfirm(false);
    try {
      await leaveGroup(params.groupId);
      showToast({ message: 'Has salido del grupo', type: 'info' });
      navigation.goBack();
    } catch {
      showToast({ message: 'No se pudo salir del grupo', type: 'error' });
    }
  };

  const handleDelete = async () => {
    setDeleteConfirm(false);
    try {
      await deleteGroup(params.groupId);
      showToast({ message: 'Grupo eliminado', type: 'info' });
      navigation.goBack();
    } catch {
      showToast({ message: 'No se pudo eliminar el grupo', type: 'error' });
    }
  };

  const handleKickMember = async () => {
    if (!kickTarget) return;
    const target = kickTarget;
    setKickTarget(null);
    try {
      await removeGroupMember(params.groupId, target.user.user_id);
      showToast({ message: `@${target.user.username} ya no está en el grupo`, type: 'info' });
      await reload();
    } catch {
      showToast({ message: 'No se pudo expulsar', type: 'error' });
    }
  };

  const isAdmin = group?.my_role === 'admin';

  const menuOptions: ActionSheetOption[] = group
    ? [
        {
          label: 'Invitar amigos',
          icon: 'person-add-outline',
          tone: 'primary',
          onPress: () => setInviteOpen(true),
        },
        ...(isAdmin
          ? [
              {
                label: 'Cambiar nombre',
                icon: 'create-outline' as const,
                onPress: () =>
                  navigation.navigate('GroupEditor', { groupId: group.id, name: group.name }),
              },
            ]
          : []),
        {
          label: 'Salir del grupo',
          icon: 'exit-outline',
          tone: 'danger',
          onPress: () => setLeaveConfirm(true),
        },
        ...(isAdmin
          ? [
              {
                label: 'Eliminar grupo',
                icon: 'trash-outline' as const,
                tone: 'danger' as const,
                onPress: () => setDeleteConfirm(true),
              },
            ]
          : []),
      ]
    : [];

  if (!group && !error) {
    return (
      <Screen>
        <NavBar onBack={() => navigation.goBack()} />
        <LoadingView message="Cargando grupo..." />
      </Screen>
    );
  }

  if (!group) {
    return (
      <Screen>
        <NavBar onBack={() => navigation.goBack()} />
        <ErrorState
          message={error ?? 'Grupo no encontrado'}
          onRetry={() => void reload()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <NavBar
        title={group.name}
        onBack={() => navigation.goBack()}
        right={
          <IconButton
            icon="ellipsis-horizontal"
            accessibilityLabel="Opciones del grupo"
            onPress={() => setMenuOpen(true)}
          />
        }
      />

      <SegmentedControl
        value={view}
        onChange={(next) => {
          Keyboard.dismiss();
          setView(next);
        }}
        options={[
          { value: 'feed', label: 'Entrenos' },
          { value: 'ranking', label: 'Ranking' },
          { value: 'members', label: `Miembros · ${group.member_count}` },
        ]}
        style={styles.tabs}
      />

      {view === 'chat' ? (
        <GroupChat
          chat={chat}
          userId={currentUser?.id}
          isAdmin={isAdmin}
          draft={draft}
          onChangeDraft={setDraft}
        />
      ) : (
        <View style={styles.flex}>
          <ScrollView
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void handleRefresh()}
                tintColor={colors.textMuted}
              />
            }
          >
            {view === 'feed' ? (
              <FeedTab
                items={feedItems}
                total={feedTotal}
                loadingMore={loadingMore}
                onLoadMore={() => void handleLoadMoreFeed()}
              />
            ) : view === 'ranking' ? (
              <RankingTab
                ranking={ranking}
                failed={rankingFailed}
                onRetry={() => void loadRanking()}
                weekOffset={weekOffset}
                onChangeWeek={changeWeek}
              />
            ) : (
              <MembersTab
                members={group.members}
                isAdmin={isAdmin}
                currentUserId={currentUser?.id}
                onKick={setKickTarget}
                onInvite={() => setInviteOpen(true)}
              />
            )}
          </ScrollView>
          <Pressable
            onPress={() => setView('chat')}
            accessibilityRole="button"
            accessibilityLabel={
              chat.unread > 0
                ? `Abrir chat, ${pluralize(chat.unread, 'mensaje nuevo', 'mensajes nuevos')}`
                : 'Abrir chat'
            }
            style={({ pressed }) => [
              styles.chatBubble,
              {
                backgroundColor: colors.primary,
                bottom: Math.max(insets.bottom, 16) + 8,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
            ]}
          >
            <Ionicons name="chatbubble-ellipses" size={26} color={colors.primaryText} />
            {chat.unread > 0 ? (
              <View style={[styles.chatBadge, { borderColor: colors.background }]}>
                <UnreadBadge count={chat.unread} />
              </View>
            ) : null}
          </Pressable>
        </View>
      )}

      <GroupInviteSheet
        groupId={group.id}
        visible={inviteOpen}
        onClose={() => setInviteOpen(false)}
      />

      <ActionSheet
        visible={menuOpen}
        title={group.name}
        options={menuOptions}
        onClose={() => setMenuOpen(false)}
      />

      <ConfirmDialog
        visible={leaveConfirm}
        title="Salir del grupo"
        message={
          group.member_count <= 1
            ? 'No queda nadie más, así que el grupo se eliminará.'
            : 'Para volver necesitarás otra invitación.'
        }
        confirmText="Salir"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => void handleLeave()}
        onCancel={() => setLeaveConfirm(false)}
      />

      <ConfirmDialog
        visible={deleteConfirm}
        title="Eliminar grupo"
        message={`Se eliminará "${group.name}" para todos sus miembros.`}
        confirmText="Eliminar"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteConfirm(false)}
      />

      <ConfirmDialog
        visible={kickTarget !== null}
        title="Expulsar miembro"
        message={
          kickTarget ? `@${kickTarget.user.username} dejará de formar parte del grupo.` : ''
        }
        confirmText="Expulsar"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => void handleKickMember()}
        onCancel={() => setKickTarget(null)}
      />
    </Screen>
  );
}

function FeedTab({
  items,
  total,
  loadingMore,
  onLoadMore,
}: {
  items: GroupFeedWorkout[];
  total: number;
  loadingMore: boolean;
  onLoadMore: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();

  if (items.length === 0) {
    return (
      <View style={[styles.emptyCard, { backgroundColor: colors.surface }]}>
        <Ionicons name="barbell-outline" size={28} color={colors.textMuted} />
        <Text style={[styles.emptyTitle, { color: colors.text }]}>Aún no hay entrenos</Text>
      </View>
    );
  }

  return (
    <View style={styles.feedList}>
      {items.map((item) => {
        const finishedDate = new Date(item.finished_at);
        return (
          <View key={item.workout_id} style={[styles.feedCard, { backgroundColor: colors.surface }]}>
            <View style={styles.feedHeader}>
              <UserAvatar
                name={item.user.display_name || item.user.username}
                url={item.user.avatar_url}
                size={40}
              />
              <View style={styles.feedAuthor}>
                <Text style={[styles.authorName, { color: colors.text }]} numberOfLines={1}>
                  {item.user.display_name || `@${item.user.username}`}
                </Text>
                <Text style={[styles.feedTime, { color: colors.textMuted }]}>
                  {formatRelativeDays(finishedDate)} · {formatTime(finishedDate)}
                </Text>
              </View>
            </View>

            <Text style={[styles.routineTitle, { color: colors.text }]}>
              {item.routine_name || 'Entreno libre'}
            </Text>

            <View style={styles.statsRow}>
              <StatChip icon="time-outline" text={formatMinutes(item.duration_seconds)} />
              <StatChip
                icon="layers-outline"
                text={pluralize(item.completed_sets, 'serie', 'series')}
              />
              <StatChip icon="barbell-outline" text={`${formatNumber(item.total_volume_kg, 0)} kg`} />
            </View>

            {item.exercises.length > 0 ? (
              <View style={[styles.exercisesBox, { borderTopColor: colors.border }]}>
                {item.exercises.map((ex, index) => (
                  <View key={index} style={styles.exerciseRow}>
                    <View style={styles.exerciseMain}>
                      <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={1}>
                        {ex.name}
                      </Text>
                      <Text style={[styles.exerciseMeta, { color: colors.textMuted }]}>
                        {ex.muscle_group.name}
                      </Text>
                    </View>
                    <Text style={[styles.exerciseStats, { color: colors.textSecondary }]}>
                      {pluralize(ex.completed_sets, 'serie', 'series')}
                      {ex.max_weight_kg > 0 ? ` · máx ${formatWeight(ex.max_weight_kg)} kg` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}

      {items.length < total ? (
        <Button
          title="Cargar más"
          variant="secondary"
          size="md"
          loading={loadingMore}
          onPress={onLoadMore}
        />
      ) : null}
    </View>
  );
}

function StatChip({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.statChip, { backgroundColor: colors.surfaceVariant }]}>
      <Ionicons name={icon} size={13} color={colors.textSecondary} />
      <Text style={[styles.statText, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

function RankingTab({
  ranking,
  failed,
  onRetry,
  weekOffset,
  onChangeWeek,
}: {
  ranking: GroupWeeklyRanking | null;
  failed: boolean;
  onRetry: () => void;
  weekOffset: number;
  onChangeWeek: (nextOffset: number) => void;
}): React.JSX.Element {
  const { colors } = useTheme();

  if (failed) {
    return (
      <View style={[styles.listCard, { backgroundColor: colors.surface }]}>
        <LoadError onRetry={onRetry} />
      </View>
    );
  }

  if (!ranking) {
    return <ActivityIndicator color={colors.textMuted} style={styles.loader} />;
  }

  return (
    <View style={styles.rankingContainer}>
      <View style={[styles.weekBar, { backgroundColor: colors.surface }]}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel="Semana anterior"
          size={36}
          color={ranking.has_previous ? colors.text : colors.textFaint}
          onPress={() => {
            if (ranking.has_previous) onChangeWeek(weekOffset - 1);
          }}
        />
        <View style={styles.weekCenter}>
          <Text style={[styles.weekTitle, { color: colors.text }]}>
            {formatWeekRange(ranking.week_start, ranking.week_end, weekOffset)}
          </Text>
        </View>
        <IconButton
          icon="chevron-forward"
          accessibilityLabel="Semana siguiente"
          size={36}
          color={weekOffset >= 0 ? colors.textFaint : colors.text}
          onPress={() => {
            if (weekOffset < 0) onChangeWeek(weekOffset + 1);
          }}
        />
      </View>

      <View style={[styles.listCard, { backgroundColor: colors.surface }]}>
        {ranking.items.map((entry, index) => {
          const isLeader = entry.rank === 1 && entry.workouts_count > 0;
          return (
            <View
              key={entry.user.user_id}
              style={[
                styles.rankRow,
                {
                  borderTopColor: colors.border,
                  borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <View
                style={[
                  styles.rankBadge,
                  { backgroundColor: isLeader ? colors.primary : colors.surfaceVariant },
                ]}
              >
                <Text
                  style={[
                    styles.rankNum,
                    { color: isLeader ? colors.primaryText : colors.textSecondary },
                  ]}
                >
                  {entry.rank}
                </Text>
              </View>

              <UserAvatar
                name={entry.user.display_name || entry.user.username}
                url={entry.user.avatar_url}
                size={40}
              />

              <View style={styles.rankInfo}>
                <Text style={[styles.rankName, { color: colors.text }]} numberOfLines={1}>
                  {entry.user.display_name || `@${entry.user.username}`}
                </Text>
                <Text style={[styles.rankSub, { color: colors.textMuted }]}>
                  {formatNumber(entry.total_volume_kg, 0)} kg ·{' '}
                  {formatMinutes(entry.total_duration_seconds)}
                </Text>
              </View>

              <View style={styles.rankScore}>
                <Text
                  style={[
                    styles.rankCount,
                    { color: entry.workouts_count > 0 ? colors.primaryStrong : colors.textMuted },
                  ]}
                >
                  {entry.workouts_count}
                </Text>
                <Text style={[styles.rankUnit, { color: colors.textMuted }]}>
                  {entry.workouts_count === 1 ? 'entreno' : 'entrenos'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function MembersTab({
  members,
  isAdmin,
  currentUserId,
  onKick,
  onInvite,
}: {
  members: GroupMember[];
  isAdmin: boolean;
  currentUserId: string | undefined;
  onKick: (member: GroupMember) => void;
  onInvite: () => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;

  return (
    <View style={[styles.listCard, { backgroundColor: colors.surface }]}>
      {members.map((member, index) => {
        const isSelf = member.user.user_id === currentUserId;
        return (
          <View
            key={member.user.user_id}
            style={[
              styles.memberRow,
              {
                borderTopColor: colors.border,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
              },
            ]}
          >
            <UserAvatar
              name={member.user.display_name || member.user.username}
              url={member.user.avatar_url}
              size={42}
            />
            <View style={styles.memberInfo}>
              <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>
                {member.user.display_name || `@${member.user.username}`}
                {isSelf ? ' (tú)' : ''}
              </Text>
              <Text style={[styles.memberMeta, { color: colors.textSecondary }]}>
                @{member.user.username} · {member.role === 'admin' ? 'Admin' : 'Miembro'}
              </Text>
            </View>
            {isAdmin && !isSelf ? (
              <PillButton label="Expulsar" tone="neutral" onPress={() => onKick(member)} />
            ) : null}
          </View>
        );
      })}
      <Pressable
        onPress={onInvite}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.memberRow,
          {
            borderTopColor: colors.border,
            borderTopWidth: StyleSheet.hairlineWidth,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <View style={[styles.inviteIcon, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="person-add" size={18} color={accent} />
        </View>
        <Text style={[styles.memberName, { color: accent }]}>Invitar amigos</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  inviteIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 120,
  },
  flex: {
    flex: 1,
  },
  tabs: {
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 12,
  },
  chatBubble: {
    position: 'absolute',
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    borderWidth: 2,
    borderRadius: 12,
  },
  emptyCard: {
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    ...font('600'),
    fontSize: 16,
    textAlign: 'center',
  },
  feedList: {
    gap: 12,
  },
  feedCard: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  feedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedAuthor: {
    flex: 1,
    gap: 1,
  },
  authorName: {
    ...font('600'),
    fontSize: 15,
  },
  feedTime: {
    ...font('400'),
    fontSize: 12,
  },
  routineTitle: {
    ...font('700'),
    fontSize: 17,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statText: {
    ...font('500'),
    fontSize: 12,
  },
  exercisesBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  exerciseMain: {
    flex: 1,
  },
  exerciseName: {
    ...font('500'),
    fontSize: 14,
  },
  exerciseMeta: {
    ...font('400'),
    fontSize: 12,
  },
  exerciseStats: {
    ...font('500'),
    fontSize: 13,
  },
  loader: {
    paddingVertical: 32,
  },
  rankingContainer: {
    gap: 12,
  },
  weekBar: {
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekCenter: {
    alignItems: 'center',
  },
  weekTitle: {
    ...font('600'),
    fontSize: 15,
  },
  listCard: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankNum: {
    ...font('700'),
    fontSize: 13,
  },
  rankInfo: {
    flex: 1,
    gap: 2,
  },
  rankName: {
    ...font('600'),
    fontSize: 15,
  },
  rankSub: {
    ...font('400'),
    fontSize: 12,
  },
  rankScore: {
    alignItems: 'flex-end',
  },
  rankCount: {
    ...font('700'),
    fontSize: 17,
  },
  rankUnit: {
    ...font('400'),
    fontSize: 11,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    ...font('600'),
    fontSize: 15,
  },
  memberMeta: {
    ...font('400'),
    fontSize: 13,
  },
});
