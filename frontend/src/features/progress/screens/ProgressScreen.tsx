import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { EmptyState, ErrorState, LoadingView, Screen } from '@/core/components';
import type { MainTabParamList, RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { listProgressExercises } from '../api';
import type { ProgressExerciseSummary, ProgressMuscleGroupSection } from '../types';

type ProgressNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Progress'>,
  NativeStackNavigationProp<RootStackParamList>
>;

type SectionListItem = {
  title: string;
  muscleGroupId: number;
  data: ProgressExerciseSummary[];
};

const SEARCH_DEBOUNCE_MS = 300;

function formatLastDone(isoString: string): string {
  const dateObj = new Date(isoString);
  if (Number.isNaN(dateObj.getTime())) return isoString;
  return dateObj.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ProgressScreen(): React.JSX.Element {
  const navigation = useNavigation<ProgressNavProp>();
  const { colors, spacing, borderRadius } = useTheme();

  const [rawSections, setRawSections] = useState<ProgressMuscleGroupSection[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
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
      fetchExercises(debouncedQuery, false);
    }, [fetchExercises, debouncedQuery]),
  );

  const sections: SectionListItem[] = useMemo(
    () =>
      rawSections.map((section) => ({
        title: section.muscle_group.name,
        muscleGroupId: section.muscle_group.id,
        data: section.exercises,
      })),
    [rawSections],
  );

  const hasQuery = debouncedQuery.length > 0;

  if (loading && sections.length === 0) {
    return (
      <Screen>
        <LoadingView message="Cargando progreso..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={[styles.container, { paddingHorizontal: spacing.md }]}>
        <View style={{ paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.sm }}>
          <Text style={[styles.screenTitle, { color: colors.text }]}>Progreso</Text>

          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                paddingHorizontal: spacing.sm,
              },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.textMuted} />
            <TextInput
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder="Buscar ejercicio..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchInput.length > 0 && (
              <Pressable onPress={() => setSearchInput('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
        </View>

        {error ? (
          <ErrorState message={error} onRetry={() => fetchExercises(debouncedQuery, false)} />
        ) : sections.length === 0 ? (
          hasQuery ? (
            <EmptyState
              icon="search-outline"
              message="No se encontraron ejercicios"
              actionLabel="Limpiar búsqueda"
              onAction={() => setSearchInput('')}
            />
          ) : (
            <EmptyState
              icon="stats-chart-outline"
              title="Sin datos"
              message="Aún no hay datos de progreso"
              actionLabel="Ir a Rutinas"
              onAction={() => navigation.navigate('Routines')}
            />
          )
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => String(item.id)}
            stickySectionHeadersEnabled={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: spacing.xl }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => fetchExercises(debouncedQuery, true)}
                tintColor={colors.primary}
              />
            }
            renderSectionHeader={({ section }) => (
              <Text style={[styles.sectionHeader, { color: colors.textSecondary }]}>
                {section.title}
              </Text>
            )}
            renderItem={({ item }) => (
              <Pressable
                onPress={() =>
                  navigation.navigate('ExerciseProgress', {
                    exerciseId: item.id,
                    exerciseName: item.name,
                  })
                }
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderRadius: borderRadius.md,
                    padding: spacing.md,
                    marginBottom: spacing.sm,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View style={styles.rowContent}>
                  <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
                    {item.sessions === 1 ? '1 sesión' : `${item.sessions} sesiones`} · Última:{' '}
                    {formatLastDone(item.last_done_at)}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            )}
          />
        )}
      </View>
    </Screen>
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 8,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  rowContent: {
    flex: 1,
    gap: 4,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 13,
  },
});

