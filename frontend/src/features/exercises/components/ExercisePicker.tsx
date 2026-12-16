import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Button,
  EmptyState,
  ErrorState,
  LoadingView,
  NavBar,
  SearchField,
} from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { getMuscleGroups, searchExercises } from '../api';
import type { ExercisePickerProps, ExerciseSummary, MuscleGroup } from '../types';
import { equipmentLabel } from '../equipment';
import { CreateExerciseForm } from './CreateExerciseForm';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

export function ExercisePicker({
  visible,
  multiple = true,
  alreadySelectedIds = [],
  onConfirm,
  onCancel,
}: ExercisePickerProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const [items, setItems] = useState<ExerciseSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [groupsAttempt, setGroupsAttempt] = useState(0);
  const [selectedMap, setSelectedMap] = useState<Record<number, ExerciseSummary>>({});

  const alreadySet = useMemo(() => new Set(alreadySelectedIds), [alreadySelectedIds]);
  const requestIdRef = useRef(0);
  useEffect(() => {
    if (!visible) return;
    setCreating(false);
    setSelectedMap({});
    setSearchInput('');
    setDebouncedQuery('');
    setSelectedMuscleGroupId(null);
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    getMuscleGroups()
      .then((groups) => {
        if (active) setMuscleGroups(groups);
      })
      .catch(() => {
      });
    return () => {
      active = false;
    };
  }, [visible, groupsAttempt]);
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

  const handleCreated = useCallback(
    (exercise: ExerciseSummary) => {
      setCreating(false);
      setError(null);
      setItems((prev) => [exercise, ...prev.filter((item) => item.id !== exercise.id)]);
      setTotal((prev) => prev + 1);
      setSelectedMap((prev) =>
        multiple ? { ...prev, [exercise.id]: exercise } : { [exercise.id]: exercise },
      );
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
      const equipment = item.equipment ? equipmentLabel(item.equipment) : null;
      const meta = [item.is_custom ? 'Tuyo' : null, equipment, item.muscle_group.name]
        .filter(Boolean)
        .join(' · ');
      return (
        <Pressable
          onPress={() => handleToggleExercise(item)}
          style={({ pressed }) => [
            styles.row,
            {
              borderBottomColor: colors.border,
              backgroundColor: pressed ? colors.surface : 'transparent',
            },
          ]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isSelected }}
        >
          <View style={styles.rowContent}>
            <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {meta}
              {isAlreadyAdded ? ' · Ya en la rutina' : ''}
            </Text>
          </View>
          <View
            style={[
              styles.check,
              {
                borderColor: isSelected ? colors.primary : colors.surfaceStrong,
                backgroundColor: isSelected ? colors.primary : 'transparent',
              },
            ]}
          >
            {isSelected ? <Ionicons name="checkmark" size={18} color={colors.primaryText} /> : null}
          </View>
        </Pressable>
      );
    },
    [selectedMap, alreadySet, handleToggleExercise, colors],
  );

  const chips = [{ id: null as number | null, name: 'Todos' }, ...muscleGroups];
  const count = selectedList.length;
  const confirmLabel = multiple
    ? count === 0
      ? 'Añadir ejercicios'
      : count === 1
        ? 'Añadir 1 ejercicio'
        : `Añadir ${count} ejercicios`
    : 'Seleccionar';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={creating ? () => setCreating(false) : onCancel}
    >
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}
      >
        {creating ? (
          <CreateExerciseForm
            initialName={searchInput.trim()}
            initialMuscleGroupId={selectedMuscleGroupId}
            muscleGroups={muscleGroups}
            onRetryGroups={() => setGroupsAttempt((n) => n + 1)}
            onCreated={handleCreated}
            onBack={() => setCreating(false)}
          />
        ) : (
          <>
            <NavBar
              onBack={onCancel}
              backIcon="close"
              title={multiple ? 'Añadir ejercicios' : 'Elegir ejercicio'}
            />

            <SearchField
              value={searchInput}
              onChangeText={setSearchInput}
              placeholder="Buscar ejercicio"
              style={styles.search}
            />

            <View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {chips.map((group) => {
                  const isActive = selectedMuscleGroupId === group.id;
                  return (
                    <Pressable
                      key={group.id ?? 'all'}
                      onPress={() =>
                        setSelectedMuscleGroupId((prev) =>
                          group.id === null || prev === group.id ? null : group.id,
                        )
                      }
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: isActive
                            ? colors.chipSelectedBackground
                            : colors.chipBackground,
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

            <Pressable
              onPress={() => setCreating(true)}
              accessibilityRole="button"
              accessibilityLabel="Crear ejercicio personalizado"
              style={({ pressed }) => [
                styles.create,
                { backgroundColor: colors.surface, transform: [{ scale: pressed ? 0.985 : 1 }] },
              ]}
            >
              <View style={[styles.createIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons
                  name="add"
                  size={20}
                  color={isDark ? colors.primary : colors.primaryStrong}
                />
              </View>
              <Text style={[styles.createText, { color: colors.text }]} numberOfLines={1}>
                {searchInput.trim()
                  ? `Crear «${searchInput.trim()}»`
                  : 'Crear ejercicio personalizado'}
              </Text>
            </Pressable>

            <View style={styles.listContainer}>
              {loading ? (
                <LoadingView message="Cargando ejercicios..." />
              ) : error ? (
                <ErrorState
                  title="Sin conexión"
                  message={error}
                  onRetry={() => fetchExercises(0, false)}
                />
              ) : items.length === 0 ? (
                <EmptyState
                  icon="search-outline"
                  title="Sin resultados"
                  message="No hay ejercicios que coincidan con la búsqueda."
                  actionLabel={hasActiveFilters ? 'Limpiar filtros' : undefined}
                  onAction={hasActiveFilters ? handleClearFilters : undefined}
                />
              ) : (
                <FlatList
                  alwaysBounceVertical={false}
                  data={items}
                  keyExtractor={(item) => String(item.id)}
                  renderItem={renderExerciseItem}
                  contentContainerStyle={styles.list}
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

            <View
              style={[
                styles.bottomBar,
                {
                  borderTopColor: isDark ? colors.border : colors.surfaceStrong,
                  paddingBottom: Math.max(insets.bottom, 12),
                },
              ]}
            >
              <Button
                title={confirmLabel}
                onPress={() => onConfirm(selectedList)}
                disabled={count === 0}
              />
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  search: {
    marginHorizontal: 16,
    marginTop: 4,
  },
  chips: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    ...font('600'),
    fontSize: 14,
  },
  create: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 14,
  },
  createIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createText: {
    ...font('600'),
    flex: 1,
    fontSize: 15,
  },
  listContainer: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowContent: {
    flex: 1,
  },
  rowTitle: {
    ...font('500'),
    fontSize: 16,
  },
  rowSubtitle: {
    ...font('400'),
    fontSize: 13,
    marginTop: 3,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerLoader: {
    paddingVertical: 16,
  },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
