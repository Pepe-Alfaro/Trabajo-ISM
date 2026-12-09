import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  EmptyState,
  ErrorState,
  IconButton,
  LargeTitle,
  LoadingView,
  Screen,
  SegmentedControl,
} from '@/core/components';
import {
  formatMinutes,
  formatMonthYear,
  formatNumber,
  isSameDay,
  monthName,
  pluralize,
  weekdayShort,
} from '@/core/format';
import type { MainTabParamList, RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { listHistory } from '../api';
import type { HistoryItem } from '../types';

type HistoryNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'History'>,
  NativeStackNavigationProp<RootStackParamList>
>;

type Mode = 'month' | 'list';

const PAGE_SIZE = 50;
const WEEK_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function Calendar({
  year,
  month,
  workoutDays,
  selectedDay,
  onSelectDay,
  onPrev,
  onNext,
  canGoNext,
}: {
  year: number;
  month: number;
  workoutDays: Set<number>;
  selectedDay: number | null;
  onSelectDay: (day: number | null) => void;
  onPrev: () => void;
  onNext: () => void;
  canGoNext: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const today = new Date();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <View style={[styles.calendar, { backgroundColor: colors.surface }]}>
      <View style={styles.calendarHeader}>
        <Text style={[styles.calendarTitle, { color: colors.text }]}>
          {formatMonthYear(year, month)}
        </Text>
        <View style={styles.calendarNav}>
          <IconButton icon="chevron-back" onPress={onPrev} accessibilityLabel="Mes anterior" size={40} />
          <IconButton
            icon="chevron-forward"
            onPress={onNext}
            accessibilityLabel="Mes siguiente"
            size={40}
            color={canGoNext ? colors.text : colors.textFaint}
          />
        </View>
      </View>
      <View style={styles.weekRow}>
        {WEEK_LABELS.map((label, i) => (
          <Text key={`${label}-${i}`} style={[styles.weekLabel, { color: colors.textMuted }]}>
            {label}
          </Text>
        ))}
      </View>
      {weeks.map((week, wi) => (
        <View key={wi} style={styles.weekRow}>
          {week.map((day, di) => {
            if (day === null) return <View key={di} style={styles.dayCell} />;
            const trained = workoutDays.has(day);
            const isToday = isSameDay(new Date(year, month, day), today);
            const selected = selectedDay === day;
            return (
              <Pressable
                key={di}
                style={styles.dayCell}
                disabled={!trained}
                onPress={() => onSelectDay(selected ? null : day)}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: !trained }}
                accessibilityLabel={`${day}${trained ? ', con entreno' : ''}`}
              >
                <View
                  style={[
                    styles.dayCircle,
                    trained ? { backgroundColor: colors.primary } : null,
                    (isToday && !trained) || selected
                      ? { borderWidth: 2, borderColor: colors.text }
                      : null,
                  ]}
                >
                  <Text
                    style={[
                      trained || isToday ? styles.dayTextStrong : styles.dayText,
                      { color: trained ? colors.primaryText : colors.textSecondary },
                    ]}
                  >
                    {day}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function HistoryRow({ item, onPress }: { item: HistoryItem; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const date = new Date(item.started_at);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.985 : 1 }] },
      ]}
    >
      <View style={styles.dateBadge}>
        <Text style={[styles.dateWeekday, { color: colors.textMuted }]}>
          {weekdayShort(date).toUpperCase()}
        </Text>
        <Text style={[styles.dateDay, { color: colors.text }]}>{date.getDate()}</Text>
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
          {item.routine_name ?? 'Entreno libre'}
        </Text>
        <Text style={[styles.rowMeta, { color: colors.textSecondary }]}>
          {formatMinutes(item.duration_seconds)} · {pluralize(item.completed_sets, 'serie', 'series')}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={[styles.rowVolume, { color: colors.text }]}>
          {formatNumber(item.total_volume_kg, 0)} kg
        </Text>
        {item.is_shared ? <Ionicons name="people" size={14} color={colors.textMuted} /> : null}
      </View>
    </Pressable>
  );
}

export function HistoryScreen(): React.JSX.Element {
  const navigation = useNavigation<HistoryNavProp>();
  const { colors } = useTheme();

  const [mode, setMode] = useState<Mode>('month');
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const requestIdRef = useRef(0);
  const loadedRef = useRef(false);

  const fetchHistory = useCallback(async (offset: number, kind: 'initial' | 'refresh' | 'more') => {
    const reqId = ++requestIdRef.current;
    if (kind === 'initial') setLoading(true);
    if (kind === 'refresh') setRefreshing(true);
    if (kind === 'more') setLoadingMore(true);
    if (kind !== 'more') setError(null);
    try {
      const res = await listHistory({ limit: PAGE_SIZE, offset });
      if (reqId !== requestIdRef.current) return;
      loadedRef.current = true;
      setTotal(res.total);
      setItems((prev) => {
        if (kind !== 'more') return res.items;
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...res.items.filter((item) => !seen.has(item.id))];
      });
    } catch {
      if (reqId !== requestIdRef.current) return;
      if (kind !== 'more') setError('No hemos podido cargar tu historial.');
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
      void fetchHistory(0, loadedRef.current ? 'refresh' : 'initial');
    }, [fetchHistory]),
  );

  const hasMore = items.length < total;
  const busy = loading || refreshing || loadingMore;

  const handleLoadMore = useCallback(() => {
    if (busy || !hasMore) return;
    void fetchHistory(items.length, 'more');
  }, [busy, hasMore, items.length, fetchHistory]);

  const oldestLoadedTs =
    items.length > 0 ? new Date(items[items.length - 1].started_at).getTime() : null;
  const monthStartTs = new Date(cursor.year, cursor.month, 1).getTime();

  useEffect(() => {
    if (mode !== 'month' || oldestLoadedTs === null) return;
    if (oldestLoadedTs >= monthStartTs) handleLoadMore();
  }, [mode, oldestLoadedTs, monthStartTs, handleLoadMore]);

  const monthItems = useMemo(
    () =>
      items.filter((item) => {
        const date = new Date(item.started_at);
        return date.getFullYear() === cursor.year && date.getMonth() === cursor.month;
      }),
    [items, cursor],
  );

  const workoutDays = useMemo(
    () => new Set(monthItems.map((item) => new Date(item.started_at).getDate())),
    [monthItems],
  );

  const visibleMonthItems = selectedDay
    ? monthItems.filter((item) => new Date(item.started_at).getDate() === selectedDay)
    : monthItems;

  const now = new Date();
  const canGoNext =
    cursor.year < now.getFullYear() ||
    (cursor.year === now.getFullYear() && cursor.month < now.getMonth());

  const shiftMonth = (delta: number) => {
    if (delta > 0 && !canGoNext) return;
    setSelectedDay(null);
    setCursor((prev) => {
      const date = new Date(prev.year, prev.month + delta, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  };

  const openWorkout = (item: HistoryItem) =>
    navigation.navigate('WorkoutDetail', { workoutId: item.id });

  const header = (
    <LargeTitle
      title="Historial"
      right={
        items.length > 0 ? (
          <SegmentedControl
            options={[
              { value: 'month', label: 'Mes' },
              { value: 'list', label: 'Lista' },
            ]}
            value={mode}
            onChange={setMode}
            style={styles.toggle}
          />
        ) : undefined
      }
    />
  );

  if (loading && items.length === 0) {
    return (
      <Screen>
        {header}
        <LoadingView message="Cargando historial..." />
      </Screen>
    );
  }

  if (error && items.length === 0) {
    return (
      <Screen>
        {header}
        <ErrorState
          title="Sin conexión"
          message="No hemos podido cargar tu historial. Los entrenos que registres se guardan en el móvil y se sincronizarán después."
          onRetry={() => fetchHistory(0, 'initial')}
        />
      </Screen>
    );
  }

  if (items.length === 0) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon="calendar-clear-outline"
          title="Todavía no hay entrenos"
          message="Cuando termines tu primera sesión aparecerá aquí con todas sus series."
          actionLabel="Empezar entrenamiento"
          onAction={() => navigation.navigate('Home')}
        />
      </Screen>
    );
  }

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={() => fetchHistory(0, 'refresh')}
      tintColor={colors.primary}
    />
  );

  const footer = loadingMore ? (
    <View style={styles.loader}>
      <ActivityIndicator size="small" color={colors.primary} />
    </View>
  ) : undefined;

  const renderRow = ({ item }: { item: HistoryItem }) => (
    <HistoryRow item={item} onPress={() => openWorkout(item)} />
  );

  return (
    <Screen>
      {header}
      {mode === 'list' ? (
        <FlatList
          key="list"
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderRow}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={styles.list}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.4}
          refreshControl={refreshControl}
          ListFooterComponent={footer}
        />
      ) : (
        <FlatList
          key="month"
          data={visibleMonthItems}
          keyExtractor={(item) => item.id}
          renderItem={renderRow}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={styles.list}
          refreshControl={refreshControl}
          ListHeaderComponent={
            <View style={styles.calendarWrap}>
              <Calendar
                year={cursor.year}
                month={cursor.month}
                workoutDays={workoutDays}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                onPrev={() => shiftMonth(-1)}
                onNext={() => shiftMonth(1)}
                canGoNext={canGoNext}
              />
            </View>
          }
          ListEmptyComponent={
            loadingMore ? undefined : (
              <Text style={[styles.emptyMonth, { color: colors.textSecondary }]}>
                Sin entrenos en {monthName(cursor.month).toLowerCase()}.
              </Text>
            )
          }
          ListFooterComponent={footer}
        />
      )}
    </Screen>
  );
}

function Separator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  toggle: {
    width: 136,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  separator: {
    height: 10,
  },
  loader: {
    paddingVertical: 20,
  },
  calendarWrap: {
    marginBottom: 16,
  },
  calendar: {
    borderRadius: 20,
    padding: 12,
    paddingTop: 8,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  calendarTitle: {
    ...font('600'),
    fontSize: 17,
    marginLeft: 6,
  },
  calendarNav: {
    flexDirection: 'row',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekLabel: {
    ...font('500'),
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    paddingVertical: 6,
  },
  dayCell: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    ...font('500'),
    fontSize: 15,
  },
  dayTextStrong: {
    ...font('700'),
    fontSize: 15,
  },
  emptyMonth: {
    ...font('400'),
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 14,
  },
  dateBadge: {
    width: 40,
    alignItems: 'center',
  },
  dateWeekday: {
    ...font('600'),
    fontSize: 11,
    letterSpacing: 0.5,
  },
  dateDay: {
    ...font('600'),
    fontSize: 22,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    ...font('600'),
    fontSize: 17,
  },
  rowMeta: {
    ...font('400'),
    fontSize: 13,
    marginTop: 3,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowVolume: {
    ...font('600'),
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
});
