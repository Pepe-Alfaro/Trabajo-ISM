import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { EmptyState, ErrorState, LoadingView, Screen } from '@/core/components';
import type { MainTabParamList, RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { listHistory } from '../api';
import type { HistoryItem } from '../types';
import { formatDateTimeEs, formatDurationHMM, formatVolumeKg } from '../utils';

type HistoryNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'History'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const PAGE_SIZE = 20;

export function HistoryScreen(): React.JSX.Element {
  const navigation = useNavigation<HistoryNavProp>();
  const { colors, spacing, borderRadius } = useTheme();

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const fetchHistory = useCallback(async (offset: number, mode: 'initial' | 'refresh' | 'more') => {
    const reqId = ++requestIdRef.current;

    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'more') setLoadingMore(true);
    if (mode !== 'more') setError(null);

    try {
      const res = await listHistory({ limit: PAGE_SIZE, offset });
      if (reqId !== requestIdRef.current) return;

      setTotal(res.total);
      setItems((prev) => {
        if (mode !== 'more') return res.items;
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of res.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            merged.push(item);
          }
        }
        return merged;
      });
    } catch {
      if (reqId !== requestIdRef.current) return;
      if (mode !== 'more') {
        setError('No se pudo cargar el historial de entrenamientos.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchHistory(0, items.length > 0 ? 'refresh' : 'initial');
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fetchHistory]),
  );

  const handleLoadMore = useCallback(() => {
    if (loading || refreshing || loadingMore || items.length >= total) return;
    fetchHistory(items.length, 'more');
  }, [loading, refreshing, loadingMore, items.length, total, fetchHistory]);

  const renderItem = ({ item }: { item: HistoryItem }) => {
    const { date, time } = formatDateTimeEs(item.started_at);
    const title = item.routine_name ?? 'Entrenamiento libre';

    return (
      <Pressable
        onPress={() => navigation.navigate('WorkoutDetail', { workoutId: item.id })}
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
        <View style={styles.cardTopRow}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          {item.is_shared && (
            <View
              style={[
                styles.sharedBadge,
                {
                  backgroundColor: `${colors.primary}20`,
                  borderRadius: borderRadius.full,
                },
              ]}
            >
              <Ionicons name="people-outline" size={12} color={colors.primary} />
              <Text style={[styles.sharedBadgeText, { color: colors.primary }]}>Compartido</Text>
            </View>
          )}
        </View>

        <Text style={[styles.dateText, { color: colors.textSecondary }]}>
          {date}
          {time ? ` · ${time}` : ''}
        </Text>

        <View style={[styles.metricsRow, { marginTop: spacing.sm, borderTopColor: colors.border }]}>
          <MetricPill
            icon="time-outline"
            label={formatDurationHMM(item.duration_seconds)}
            color={colors.text}
            iconColor={colors.textSecondary}
          />
          <MetricPill
            icon="checkmark-done-outline"
            label={`${item.completed_sets} series`}
            color={colors.text}
            iconColor={colors.textSecondary}
          />
          <MetricPill
            icon="barbell-outline"
            label={formatVolumeKg(item.total_volume_kg)}
            color={colors.text}
            iconColor={colors.textSecondary}
          />
        </View>
      </Pressable>
    );
  };

  if (loading && items.length === 0) {
    return (
      <Screen>
        <LoadingView message="Cargando historial..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={[styles.container, { paddingHorizontal: spacing.md }]}>
        <View style={{ paddingVertical: spacing.md }}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>Historial</Text>
        </View>

        {error ? (
          <ErrorState message={error} onRetry={() => fetchHistory(0, 'initial')} />
        ) : items.length === 0 ? (
          <EmptyState
            icon="calendar-outline"
            title="Sin entrenamientos"
            message="Aún no has terminado ningún entrenamiento"
            actionLabel="Ir a Rutinas"
            onAction={() => navigation.navigate('Routines')}
          />
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: spacing.xl }}
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.4}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchHistory(0, 'refresh')}
                tintColor={colors.primary}
              />
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color={colors.primary} />
                </View>
              ) : undefined
            }
          />
        )}
      </View>
    </Screen>
  );
}

type MetricPillProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  iconColor: string;
};

function MetricPill({ icon, label, color, iconColor }: MetricPillProps): React.JSX.Element {
  return (
    <View style={styles.metricPill}>
      <Ionicons name={icon} size={14} color={iconColor} />
      <Text style={[styles.metricText, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: '800',
  },
  card: {
    borderWidth: 1,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
  },
  sharedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sharedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dateText: {
    fontSize: 13,
    marginTop: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metricText: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});

