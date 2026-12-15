import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import {
  ActionSheet,
  type ActionSheetOption,
  Badge,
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

import { PillButton } from '../components/PersonRow';
import {
  deleteGroup,
  getGroupDetail,
  getGroupFeed,
  getGroupWeeklyRanking,
  joinPublicGroup,
  leaveGroup,
  regenerateInviteCode,
  removeGroupMember,
  updateGroup,
} from '../groupsApi';
import type {
  GroupDetail,
  GroupFeedWorkout,
  GroupMember,
  GroupWeeklyRanking,
} from '../types';

type NavProp = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'GroupDetail'>;
type GroupTab = 'feed' | 'ranking' | 'members';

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

  const [tab, setTab] = useState<GroupTab>('feed');
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [feedItems, setFeedItems] = useState<GroupFeedWorkout[]>([]);
  const [feedTotal, setFeedTotal] = useState(0);
  const [ranking, setRanking] = useState<GroupWeeklyRanking | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [kickTarget, setKickTarget] = useState<GroupMember | null>(null);

  const loadAll = useCallback(
    async (targetWeekOffset: number) => {
      try {
        const detail = await getGroupDetail(params.groupId);
        setGroup(detail);
        setError(null);

        if (detail.my_role !== null) {
          const [feedRes, rankRes] = await Promise.all([
            getGroupFeed(params.groupId, FEED_PAGE_SIZE, 0),
            getGroupWeeklyRanking(params.groupId, targetWeekOffset),
          ]);
          setFeedItems(feedRes.items);
          setFeedTotal(feedRes.total);
          setRanking(rankRes);
        } else {
          setFeedItems([]);
          setFeedTotal(0);
          setRanking(null);
        }
      } catch (err) {
        setError(isApiError(err) ? err.message : 'No se pudo cargar el grupo');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [params.groupId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadAll(weekOffset);
    }, [loadAll, weekOffset]),
  );

  const handleRefresh = () => {
    setRefreshing(true);
    void loadAll(weekOffset);
  };

  const handleLoadMoreFeed = async () => {
    if (loadingMore || feedItems.length >= feedTotal) return;
    setLoadingMore(true);
    try {
      const next = await getGroupFeed(params.groupId, FEED_PAGE_SIZE, feedItems.length);
      setFeedItems((prev) => [...prev, ...next.items]);
      setFeedTotal(next.total);
    } catch {
      showToast({ message: 'No se pudieron cargar más entrenos', type: 'error' });
    } finally {
      setLoadingMore(false);
    }
  };

  const handleWeekChange = async (nextOffset: number) => {
    if (nextOffset > 0 || nextOffset < -52) return;
    setWeekOffset(nextOffset);
    try {
      const rankRes = await getGroupWeeklyRanking(params.groupId, nextOffset);
      setRanking(rankRes);
    } catch {
      showToast({ message: 'No se pudo cargar el ranking', type: 'error' });
    }
  };

  const handleJoin = async () => {
    setJoining(true);
    try {
      await joinPublicGroup(params.groupId);
      showToast({ message: 'Te has unido al grupo', type: 'success' });
      await loadAll(weekOffset);
    } catch (err) {
      showToast({
        message: isApiError(err) ? err.message : 'No se pudo unir al grupo',
        type: 'error',
      });
    } finally {
      setJoining(false);
    }
  };

  const handleShareCode = async () => {
    if (!group?.invite_code) return;
    try {
      await Share.share({
        message: `Únete a mi grupo "${group.name}" en Lift con el código: ${group.invite_code}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleRegenerateCode = async () => {
    try {
      const updated = await regenerateInviteCode(params.groupId);
      setGroup(updated);
      showToast({ message: 'Código de invitación actualizado', type: 'success' });
    } catch {
      showToast({ message: 'No se pudo regenerar el código', type: 'error' });
    }
  };

  const handleToggleVisibility = async () => {
    if (!group) return;
    try {
      const updated = await updateGroup(params.groupId, { is_public: !group.is_public });
      setGroup(updated);
      showToast({
        message: updated.is_public ? 'Grupo cambiado a público' : 'Grupo cambiado a privado',
        type: 'success',
      });
    } catch {
      showToast({ message: 'No se pudo actualizar el grupo', type: 'error' });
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
      await removeGroupMember(params.groupId, target.user.id);
      showToast({ message: `@${target.user.username} eliminado del grupo`, type: 'info' });
      await loadAll(weekOffset);
    } catch {
      showToast({ message: 'No se pudo eliminar al miembro', type: 'error' });
    }
  };

  const isMember = group?.my_role !== null;
  const isAdmin = group?.my_role === 'admin';

  const menuOptions: ActionSheetOption[] = group
    ? [
        ...(group.invite_code
          ? [
              {
                label: 'Compartir código de invitación',
                icon: 'share-outline' as const,
                tone: 'primary' as const,
                onPress: () => {
                  setMenuOpen(false);
                  void handleShareCode();
                },
              },
            ]
          : []),
        ...(isAdmin
          ? [
              {
                label: 'Regenerar código de invitación',
                icon: 'refresh-outline' as const,
                onPress: () => {
                  setMenuOpen(false);
                  void handleRegenerateCode();
                },
              },
              {
                label: group.is_public ? 'Hacer grupo privado' : 'Hacer grupo público',
                icon: group.is_public ? ('lock-closed-outline' as const) : ('globe-outline' as const),
                onPress: () => {
                  setMenuOpen(false);
                  void handleToggleVisibility();
                },
              },
            ]
          : []),
        {
          label: 'Salir del grupo',
          icon: 'exit-outline',
          tone: 'danger',
          onPress: () => {
            setMenuOpen(false);
            setLeaveConfirm(true);
          },
        },
        ...(isAdmin
          ? [
              {
                label: 'Eliminar grupo',
                icon: 'trash-outline' as const,
                tone: 'danger' as const,
                onPress: () => {
                  setMenuOpen(false);
                  setDeleteConfirm(true);
                },
              },
            ]
          : []),
      ]
    : [];

  if (loading && !group) {
    return (
      <Screen>
        <NavBar onBack={() => navigation.goBack()} />
        <LoadingView message="Cargando grupo..." />
      </Screen>
    );
  }

  if (error || !group) {
    return (
      <Screen>
        <NavBar onBack={() => navigation.goBack()} />
        <ErrorState
          message={error ?? 'Grupo no encontrado'}
          onRetry={() => void loadAll(weekOffset)}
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
          isMember ? (
            <IconButton
              icon="ellipsis-horizontal"
              accessibilityLabel="Opciones del grupo"
              onPress={() => setMenuOpen(true)}
            />
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.textMuted}
          />
        }
      >
        <View style={[styles.headerCard, { backgroundColor: colors.surface }]}>
          <View style={styles.headerTop}>
            <View style={[styles.badgeRow, { backgroundColor: colors.surfaceVariant }]}>
              <Ionicons
                name={group.is_public ? 'globe-outline' : 'lock-closed-outline'}
                size={13}
                color={colors.textSecondary}
              />
              <Text style={[styles.badgeText, { color: colors.textSecondary }]}>
                {group.is_public ? 'Público' : 'Privado'}
              </Text>
            </View>
            <Text style={[styles.memberCount, { color: colors.textSecondary }]}>
              {pluralize(group.member_count, 'miembro', 'miembros')}
            </Text>
          </View>

          {group.description ? (
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              {group.description}
            </Text>
          ) : null}

          {group.invite_code ? (
            <Pressable
              onPress={() => void handleShareCode()}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.inviteBox,
                {
                  backgroundColor: colors.surfaceVariant,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <View>
                <Text style={[styles.inviteLabel, { color: colors.textMuted }]}>
                  Código de invitación
                </Text>
                <Text style={[styles.inviteCode, { color: colors.text }]}>{group.invite_code}</Text>
              </View>
              <View style={[styles.sharePill, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="share-outline" size={16} color={colors.primaryStrong} />
                <Text style={[styles.shareText, { color: colors.primaryStrong }]}>Invitar</Text>
              </View>
            </Pressable>
          ) : (
            <Button
              title="Unirme al grupo"
              size="md"
              loading={joining}
              onPress={() => void handleJoin()}
              style={styles.joinBtn}
            />
          )}
        </View>

        {isMember ? (
          <>
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: 'feed', label: 'Actividad' },
                { value: 'ranking', label: 'Ranking' },
                { value: 'members', label: 'Miembros' },
              ]}
              style={styles.tabs}
            />

            {tab === 'feed' ? (
              <FeedTab
                items={feedItems}
                total={feedTotal}
                loadingMore={loadingMore}
                onLoadMore={() => void handleLoadMoreFeed()}
              />
            ) : tab === 'ranking' ? (
              <RankingTab
                ranking={ranking}
                weekOffset={weekOffset}
                onChangeWeek={(next) => void handleWeekChange(next)}
              />
            ) : (
              <MembersTab
                members={group.members}
                isAdmin={isAdmin}
                currentUserId={currentUser?.id}
                onKick={setKickTarget}
              />
            )}
          </>
        ) : (
          <MembersTab
            members={group.members}
            isAdmin={false}
            currentUserId={currentUser?.id}
            onKick={setKickTarget}
          />
        )}
      </ScrollView>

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
            ? 'Eres el último miembro. Si sales, el grupo se eliminará.'
            : `Dejarás de ver la actividad y el ranking de "${group.name}".`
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
        <Text style={[styles.emptyTitle, { color: colors.text }]}>
          Sin entrenamientos finalizados aún
        </Text>
        <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
          Cuando alguien del grupo termine un entrenamiento aparecerá aquí con sus ejercicios.
        </Text>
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
              <Badge label="Finalizado" />
            </View>

            <Text style={[styles.routineTitle, { color: colors.text }]}>
              {item.routine_name || 'Entrenamiento libre'}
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
                {item.exercises.map((ex) => (
                  <View key={`${item.workout_id}-${ex.id}`} style={styles.exerciseRow}>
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
  weekOffset,
  onChangeWeek,
}: {
  ranking: GroupWeeklyRanking | null;
  weekOffset: number;
  onChangeWeek: (nextOffset: number) => void;
}): React.JSX.Element {
  const { colors } = useTheme();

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
          onPress={() => onChangeWeek(weekOffset - 1)}
        />
        <View style={styles.weekCenter}>
          <Text style={[styles.weekTitle, { color: colors.text }]}>
            {formatWeekRange(ranking.week_start, ranking.week_end, weekOffset)}
          </Text>
          <Text style={[styles.weekDates, { color: colors.textMuted }]}>
            {ranking.week_start} al {ranking.week_end}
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
              key={entry.user.id}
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
}: {
  members: GroupMember[];
  isAdmin: boolean;
  currentUserId: string | undefined;
  onKick: (member: GroupMember) => void;
}): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <View style={[styles.listCard, { backgroundColor: colors.surface }]}>
      {members.map((member, index) => {
        const isSelf = member.user.id === currentUserId;
        return (
          <View
            key={member.user.id}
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
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  headerCard: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    ...font('600'),
    fontSize: 12,
  },
  memberCount: {
    ...font('500'),
    fontSize: 13,
  },
  description: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 20,
  },
  inviteBox: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inviteLabel: {
    ...font('500'),
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  inviteCode: {
    ...font('700'),
    fontSize: 18,
    letterSpacing: 1.5,
    marginTop: 2,
  },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  shareText: {
    ...font('600'),
    fontSize: 13,
  },
  joinBtn: {
    marginTop: 4,
  },
  tabs: {
    marginTop: 16,
    marginBottom: 16,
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
  emptyBody: {
    ...font('400'),
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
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
  weekDates: {
    ...font('400'),
    fontSize: 12,
    marginTop: 2,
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
