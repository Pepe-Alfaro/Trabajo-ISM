import { Ionicons } from '@expo/vector-icons';
import type { RouteProp } from '@react-navigation/native';
import { useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

import { EmptyState, ErrorState, LoadingView, Screen } from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';

import { getExerciseProgress } from '../api';
import type { ExerciseProgressResponse, ProgressPoint } from '../types';

type ExerciseProgressRouteProp = RouteProp<RootStackParamList, 'ExerciseProgress'>;

type ChartDatum = {
  value: number;
  label: string;
  fullDate: string;
  dataPointText?: string;
};

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function formatFullDate(isoDate: string): string {
  const dateObj = new Date(isoDate);
  if (Number.isNaN(dateObj.getTime())) return isoDate;
  return dateObj.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatKg(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${value} kg`;
}

export function ExerciseProgressScreen(): React.JSX.Element {
  const route = useRoute<ExerciseProgressRouteProp>();
  const { exerciseId, exerciseName } = route.params;

  const { width: windowWidth } = useWindowDimensions();
  const { colors, spacing, borderRadius } = useTheme();

  const [progress, setProgress] = useState<ExerciseProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getExerciseProgress(exerciseId);
      setProgress(data);
    } catch {
      setError('No se pudo cargar la evolución de este ejercicio.');
    } finally {
      setLoading(false);
    }
  }, [exerciseId]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const chartData: ChartDatum[] = useMemo(() => {
    if (!progress) return [];
    return progress.points.map((point: ProgressPoint) => ({
      value: point.max_weight_kg,
      label: formatShortDate(point.date),
      fullDate: formatFullDate(point.date),
    }));
  }, [progress]);

  const chartWidth = Math.max(220, windowWidth - spacing.md * 4 - 44);

  if (loading) {
    return (
      <Screen>
        <LoadingView message="Cargando estadísticas..." />
      </Screen>
    );
  }

  if (error || !progress) {
    return (
      <Screen>
        <ErrorState message={error ?? 'Error al cargar el progreso'} onRetry={loadProgress} />
      </Screen>
    );
  }

  const displayName = progress.exercise.name || exerciseName || 'Ejercicio';

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.md,
          paddingBottom: spacing.xl,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: colors.text }]}>{displayName}</Text>

        {/* Stat cards */}
        <View style={[styles.statsRow, { gap: spacing.sm }]}>
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.md,
              },
            ]}
          >
            <View style={styles.statHeader}>
              <Ionicons name="trophy-outline" size={16} color={colors.primary} />
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Mejor marca</Text>
            </View>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {progress.has_weight_data ? formatKg(progress.best_kg) : '—'}
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.md,
              },
            ]}
          >
            <View style={styles.statHeader}>
              <Ionicons name="time-outline" size={16} color={colors.primary} />
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                Última sesión
              </Text>
            </View>
            <Text style={[styles.statValue, { color: colors.text }]}>
              {progress.has_weight_data ? formatKg(progress.last_kg) : '—'}
            </Text>
          </View>
        </View>

        {/* Chart or special state */}
        {!progress.has_weight_data ? (
          <View
            style={[
              styles.noticeCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.lg,
              },
            ]}
          >
            <EmptyState
              icon="body-outline"
              message="Este ejercicio no tiene peso registrado"
            />
          </View>
        ) : progress.points.length === 0 ? (
          <View
            style={[
              styles.noticeCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.lg,
              },
            ]}
          >
            <EmptyState
              icon="stats-chart-outline"
              message="Aún no hay sesiones registradas para este ejercicio"
            />
          </View>
        ) : progress.points.length === 1 ? (
          <View
            style={[
              styles.noticeCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[styles.singlePointWeight, { color: colors.primary }]}>
              {progress.points[0].max_weight_kg} kg
            </Text>
            <Text style={[styles.singlePointDate, { color: colors.textSecondary }]}>
              {formatFullDate(progress.points[0].date)}
            </Text>
            <Text style={[styles.singlePointHint, { color: colors.textSecondary }]}>
              Necesitas al menos dos sesiones para ver la evolución
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.chartCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderRadius: borderRadius.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={[styles.chartTitle, { color: colors.text }]}>
              Evolución del peso máximo (kg)
            </Text>
            <Text style={[styles.chartHint, { color: colors.textMuted }]}>
              Toca un punto de la gráfica para ver fecha y peso exactos
            </Text>

            <View style={{ marginTop: spacing.md }}>
              <LineChart
                data={chartData}
                width={chartWidth}
                height={210}
                color={colors.primary}
                thickness={3}
                dataPointsColor={colors.primary}
                dataPointsRadius={5}
                areaChart
                startFillColor={colors.primary}
                endFillColor={colors.background}
                startOpacity={0.22}
                endOpacity={0.02}
                yAxisTextStyle={{ color: colors.textSecondary, fontSize: 11 }}
                xAxisLabelTextStyle={{ color: colors.textSecondary, fontSize: 10 }}
                yAxisColor={colors.border}
                xAxisColor={colors.border}
                rulesColor={colors.border}
                rulesType="dashed"
                noOfSections={4}
                initialSpacing={18}
                endSpacing={18}
                spacing={Math.max(46, Math.floor((chartWidth - 36) / Math.max(1, chartData.length - 1)))}
                pointerConfig={{
                  pointerStripColor: colors.primary,
                  pointerStripWidth: 1,
                  pointerColor: colors.primary,
                  radius: 6,
                  pointerLabelWidth: 130,
                  pointerLabelHeight: 56,
                  activatePointersOnLongPress: false,
                  autoAdjustPointerLabelPosition: true,
                  pointerLabelComponent: (items: ChartDatum[]) => {
                    const point = items[0];
                    if (!point) return null;
                    return (
                      <View
                        style={[
                          styles.tooltip,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.primary,
                            borderRadius: borderRadius.sm,
                          },
                        ]}
                      >
                        <Text style={[styles.tooltipWeight, { color: colors.text }]}>
                          {point.value} kg
                        </Text>
                        <Text style={[styles.tooltipDate, { color: colors.textSecondary }]}>
                          {point.fullDate}
                        </Text>
                      </View>
                    );
                  },
                }}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 24,
    fontWeight: '800',
  },
  statsRow: {
    flexDirection: 'row',
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    gap: 6,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  chartCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  chartHint: {
    fontSize: 12,
    marginTop: 2,
  },
  tooltip: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipWeight: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tooltipDate: {
    fontSize: 11,
  },
  noticeCard: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  singlePointWeight: {
    fontSize: 28,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  singlePointDate: {
    fontSize: 14,
    fontWeight: '600',
  },
  singlePointHint: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
  },
});

