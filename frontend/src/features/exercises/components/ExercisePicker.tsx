import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button, EmptyState, ErrorState, LoadingView } from '@/core/components';
import { useTheme } from '@/core/theme';

import { getMuscleGroups, searchExercises } from '../api';
import type { ExercisePickerProps, ExerciseSummary, MuscleGroup } from '../types';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

export function ExercisePicker({
  visible,
  multiple = true,
  alreadySelectedIds = [],
  onConfirm,
  onCancel,
}: ExercisePickerProps): React.JSX.Element {
  const theme = useTheme();
  const { colors, spacing, borderRadius } = theme;

  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [items, setItems] = useState<ExerciseSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedMap, setSelectedMap] = useState<Record<number, ExerciseSummary>>({});

  const alreadySet = useMemo(() => new Set(alreadySelectedIds), [alreadySelectedIds]);
  const requestIdRef = useRef(0);

  // Reset local picker state whenever modal opens
  useEffect(() => {
    if (!visible) return;
    setSelectedMap({});
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedMuscleGroupId(null);
  }, [visible]);

  // Load muscle groups when visible
  useEffect(() => {
    if (!visible) return;
    let active = true;
    getMuscleGroups()
      .then((groups) => {
        if (active) setMuscleGroups(groups);
      })
      .catch(() => {
        // Muscle group filter chips are non-blocking if exercises load
      });
    return () => {
      active = false;
    };
  }, [visible]);

  // 300ms debounce for search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchExercises = useCallback(
    async (offset: number, append: boolean) => {
      const currentRequestId = ++requestIdRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await searchExercises({
          q: debouncedQuery || undefined,
          muscleGroupId: selectedMuscleGroupId,
          limit: PAGE_SIZE,
          offset,
        });

        if (currentRequestId !== requestIdRef.current) return;

        setTotal(res.total);
        setItems((prev) => {
          if (!append) return res.items;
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
        if (currentRequestId !== requestIdRef.current) return;
        if (!append) {
          setError('No se pudieron cargar los ejercicios. Comprueba tu conexión.');
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [debouncedQuery, selectedMuscleGroupId],
  );

  useEffect(() => {
    if (!visible) return;
    fetchExercises(0, false);
  }, [visible, fetchExercises]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || items.length >= total) return;
    fetchExercises(items.length, true);
  }, [loading, loadingMore, items.length, total, fetchExercises]);

  const handleToggleExercise = useCallback(
    (exercise: ExerciseSummary) => {
      setSelectedMap((prev) => {
        if (!multiple) {
          return prev[exercise.id] ? {} : { [exercise.id]: exercise };
        }
        const next = { ...prev };
        if (next[exercise.id]) {
          delete next[exercise.id];
        } else {
          next[exercise.id] = exercise;
        }
        return next;
      });
    },
    [multiple],
  );

  const handleClearFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedMuscleGroupId(null);
  }, []);

  const selectedList = useMemo(() => Object.values(selectedMap), [selectedMap]);
  const hasActiveFilters = searchInput.trim().length > 0 || selectedMuscleGroupId !== null;

  const renderExerciseItem = useCallback(
    ({ item }: { item: ExerciseSummary }) => {
      const isSelected = Boolean(selectedMap[item.id]);
      const isAlreadyAdded = alreadySet.has(item.id);

      return (
        <Pressable
          onPress={() => handleToggleExercise(item)}
          style={({ pressed }) => [
            styles.row,
            {
              backgroundColor: isSelected ? `${colors.primary}14` : colors.card,
              borderColor: isSelected ? colors.primary : colors.border,
              borderRadius: borderRadius.md,
              padding: spacing.md,
              marginBottom: spacing.sm,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isSelected }}
        >
          <View style={styles.rowContent}>
            <View style={styles.rowTitleRow}>
              <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                {item.name}
              </Text>
              {isAlreadyAdded && (
                <View
                  style={[
                    styles.alreadyBadge,
                    {
                      backgroundColor: colors.surfaceVariant,
                      borderRadius: borderRadius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.alreadyBadgeText, { color: colors.textSecondary }]}>
                    Ya añadido
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
              {item.muscle_group.name}
              {item.equipment ? ` · ${item.equipment}` : ''}
            </Text>
          </View>

          <View
            style={[
              styles.checkbox,
              {
                borderColor: isSelected ? colors.primary : colors.border,
                backgroundColor: isSelected ? colors.primary : 'transparent',
                borderRadius: multiple ? borderRadius.sm : borderRadius.full,
              },
            ]}
          >
            {isSelected && <Ionicons name="checkmark" size={16} color={colors.primaryText} />}
          </View>
        </Pressable>
      );
    },
    [selectedMap, alreadySet, handleToggleExercise, colors, borderRadius, spacing, multiple],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onCancel}
    >
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              borderBottomColor: colors.border,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
            },
          ]}
        >
          <Pressable
            onPress={onCancel}
            hitSlop={8}
            style={styles.headerButton}
            accessibilityLabel="Cerrar selector de ejercicios"
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            {multiple ? 'Añadir ejercicios' : 'Seleccionar ejercicio'}
          </Text>
          <View style={styles.headerButton} />
        </View>

        {/* Search input */}
        <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md }}>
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

        {/* Muscle group chips */}
        <View style={{ paddingVertical: spacing.sm }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: spacing.md, gap: spacing.xs }}
          >
            <Pressable
              onPress={() => setSelectedMuscleGroupId(null)}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    selectedMuscleGroupId === null
                      ? colors.chipSelectedBackground
                      : colors.chipBackground,
                  borderRadius: borderRadius.full,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color:
                      selectedMuscleGroupId === null ? colors.chipSelectedText : colors.chipText,
                  },
                ]}
              >
                Todos
              </Text>
            </Pressable>

            {muscleGroups.map((group) => {
              const isActive = selectedMuscleGroupId === group.id;
              return (
                <Pressable
                  key={group.id}
                  onPress={() =>
                    setSelectedMuscleGroupId((prev) => (prev === group.id ? null : group.id))
                  }
                  style={[
                    styles.chip,
                    {
                      backgroundColor: isActive
                        ? colors.chipSelectedBackground
                        : colors.chipBackground,
                      borderRadius: borderRadius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: isActive ? colors.chipSelectedText : colors.chipText },
                    ]}
                  >
                    {group.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Content */}
        <View style={styles.listContainer}>
          {loading ? (
            <LoadingView message="Cargando ejercicios..." />
          ) : error ? (
            <ErrorState message={error} onRetry={() => fetchExercises(0, false)} />
          ) : items.length === 0 ? (
            <EmptyState
              icon="barbell-outline"
              message="No se encontraron ejercicios"
              actionLabel={hasActiveFilters ? 'Limpiar filtros' : undefined}
              onAction={hasActiveFilters ? handleClearFilters : undefined}
            />
          ) : (
            <FlatList
              data={items}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderExerciseItem}
              contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl }}
              onEndReached={handleLoadMore}
              onEndReachedThreshold={0.4}
              keyboardShouldPersistTaps="handled"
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

        {/* Fixed bottom action */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              padding: spacing.md,
            },
          ]}
        >
          <Button
            title={`Añadir (${selectedList.length})`}
            onPress={() => onConfirm(selectedList)}
            disabled={selectedList.length === 0}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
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
  chip: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  listContainer: {
    flex: 1,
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
  rowTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  alreadyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  alreadyBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 13,
    textTransform: 'capitalize',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  bottomBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

