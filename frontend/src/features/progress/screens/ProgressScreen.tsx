import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';

import {
  EmptyState,
  ErrorState,
  LargeTitle,
  LoadingView,
  NavBar,
  Overline,
  Screen,
  SearchField,
} from '@/core/components';
import { formatRelativeDays, pluralize } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { listProgressExercises } from '../api';
import type { ProgressExerciseSummary, ProgressMuscleGroupSection } from '../types';

type ProgressNavProp = NativeStackNavigationProp<RootStackParamList, 'Progress'>;

const SEARCH_DEBOUNCE_MS = 300;

export function ProgressScreen(): React.JSX.Element {
  const navigation = useNavigation<ProgressNavProp>();
  const { colors } = useTheme();

  const [rawSections, setRawSections] = useState<ProgressMuscleGroupSection[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchExercises = useCallback(async (q: string, isRefresh = false) => {
    const reqId = ++requestIdRef.current;
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const data = await listProgressExercises(q || undefined);
      if (reqId !== requestIdRef.current) return;
      setRawSections(data);
    } catch {
      if (reqId !== requestIdRef.current) return;
      setError('No se pudieron cargar los datos de progreso.');
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchExercises(debouncedQuery, false);
    }, [fetchExercises, debouncedQuery]),
  );

  const sections = useMemo(
    () =>
      rawSections.map((section) => ({
        title: section.muscle_group.name,
        data: section.exercises,
      })),
    [rawSections],
  );

  const hasQuery = debouncedQuery.length > 0;

  const renderItem = ({ item, index, section }: {
    item: ProgressExerciseSummary;
    index: number;
    section: { data: readonly ProgressExerciseSummary[] };
  }) => {
    const first = index === 0;
    const last = index === section.data.length - 1;
    return (
      <Pressable
        onPress={() =>
          navigation.navigate('ExerciseProgress', { exerciseId: item.id, exerciseName: item.name })
        }
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.row,
          {
            backgroundColor: pressed ? colors.surfaceVariant : colors.surface,
            borderTopLeftRadius: first ? 18 : 0,
            borderTopRightRadius: first ? 18 : 0,
            borderBottomLeftRadius: last ? 18 : 0,
            borderBottomRightRadius: last ? 18 : 0,
            borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
          },
        ]}
      >
        <View style={styles.rowContent}>
          <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
            {pluralize(item.sessions, 'sesión', 'sesiones')} ·{' '}
            {formatRelativeDays(new Date(item.last_done_at))}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>
    );
  };

  const content = (() => {
    if (loading && sections.length === 0) return <LoadingView message="Cargando progreso..." />;
    if (error) {
      return (
        <ErrorState
          title="Sin conexión"
          message={error}
          onRetry={() => fetchExercises(debouncedQuery, false)}
        />
      );
    }
    if (sections.length === 0) {
      return hasQuery ? (
        <EmptyState
          icon="search-outline"
          title="Sin resultados"
          message="No hay ejercicios con ese nombre en tu historial."
          actionLabel="Limpiar búsqueda"
          onAction={() => setSearchInput('')}
        />
      ) : (
        <EmptyState
          icon="stats-chart-outline"
          title="Aún no hay progreso"
          message="Cuando completes series, aquí verás cómo evoluciona cada ejercicio."
        />
      );
    }
    return (
      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchExercises(debouncedQuery, true)}
            tintColor={colors.primary}
          />
        }
        renderSectionHeader={({ section }) => (
          <Overline style={styles.sectionHeader}>{section.title}</Overline>
        )}
        renderItem={renderItem}
      />
    );
  })();

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} />
      <LargeTitle title="Progreso" style={styles.title} />
      <SearchField
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder="Buscar ejercicio"
        style={styles.search}
      />
      {content}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    paddingTop: 0,
  },
  search: {
    marginHorizontal: 16,
    marginBottom: 8,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  sectionHeader: {
    marginTop: 20,
    marginBottom: 10,
    marginLeft: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    ...font('600'),
    fontSize: 16,
  },
  rowSubtitle: {
    ...font('400'),
    fontSize: 13,
    marginTop: 3,
  },
});
