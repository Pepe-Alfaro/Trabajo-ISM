import type { RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  EmptyState,
  ErrorState,
  LoadingView,
  NavBar,
  Overline,
  Screen,
  SegmentedControl,
} from '@/core/components';
import { formatDayMonth, formatNumber, formatSet, monthShort } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';

import { getExerciseProgress } from '../api';
import { LineChart } from '../components/LineChart';
import type { ExerciseProgressResponse, ProgressPoint } from '../types';

type ExerciseProgressRouteProp = RouteProp<RootStackParamList, 'ExerciseProgress'>;
type Metric = 'orm' | 'max' | 'volume';

const METRICS: { value: Metric; label: string }[] = [
  { value: 'orm', label: '1RM est.' },
  { value: 'max', label: 'Peso máx.' },
  { value: 'volume', label: 'Volumen' },
];

function metricValue(point: ProgressPoint, metric: Metric): number {
  if (metric === 'orm') return point.estimated_1rm_kg;
  if (metric === 'max') return point.max_weight_kg;
  return point.volume_kg;
}

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function axisLabelsFor(points: ProgressPoint[]): string[] {
  if (points.length === 0) return [];
  const first = parseDate(points[0].date);
  const last = parseDate(points[points.length - 1].date);
  const mid = parseDate(points[Math.floor((points.length - 1) / 2)].date);
  const labels = [first, mid, last].map((d) => {
    const label = monthShort(d.getMonth());
    return label.charAt(0).toUpperCase() + label.slice(1);
  });
  return labels.filter((label, i) => labels.indexOf(label) === i);
}

function monthsBetween(a: Date, b: Date): number {
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

export function ExerciseProgressScreen(): React.JSX.Element {
  const route = useRoute<ExerciseProgressRouteProp>();
  const navigation = useNavigation();
  const { exerciseId, exerciseName } = route.params;
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;

  const [progress, setProgress] = useState<ExerciseProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric>('orm');
  const [scrub, setScrub] = useState<number | null>(null);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProgress(await getExerciseProgress(exerciseId));
    } catch {
      setError('No se pudo cargar la evolución de este ejercicio.');
    } finally {
      setLoading(false);
    }
  }, [exerciseId]);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress]);

  const points = useMemo(() => progress?.points ?? [], [progress]);
  const recentPoints = useMemo(() => points.slice(-24), [points]);
  const hasWeight = progress?.has_weight_data ?? false;
  const effectiveMetric: Metric = hasWeight ? metric : 'volume';

  const summary = useMemo(() => {
    if (points.length === 0) return null;
    const last = points[points.length - 1];
    const firstDate = parseDate(points[0].date);
    const lastDate = parseDate(last.date);
    const current = metricValue(last, effectiveMetric);
    const first = metricValue(points[0], effectiveMetric);
    return {
      current,
      delta: current - first,
      months: Math.max(1, monthsBetween(firstDate, lastDate)),
      bestOrm: Math.max(...points.map((p) => p.estimated_1rm_kg)),
      bestMax: Math.max(...points.map((p) => p.max_weight_kg)),
      lastVolume: last.volume_kg,
    };
  }, [points, effectiveMetric]);

  const body = (() => {
    if (loading) return <LoadingView message="Cargando progreso..." />;
    if (error || !progress) {
      return (
        <ErrorState
          title="Sin conexión"
          message={error ?? 'No se pudo cargar el progreso.'}
          onRetry={loadProgress}
        />
      );
    }
    if (points.length === 0 || !summary) {
      return (
        <EmptyState
          icon="stats-chart-outline"
          title="Sin datos todavía"
          message="Completa series de este ejercicio para ver cómo progresas."
        />
      );
    }

    const name = progress.exercise.name || exerciseName || 'Ejercicio';
    const deltaPositive = summary.delta >= 0;
    const decimals = effectiveMetric === 'volume' ? 0 : 1;
    const scrubbed = scrub !== null ? recentPoints[scrub] : undefined;
    const headlineValue = scrubbed ? metricValue(scrubbed, effectiveMetric) : summary.current;
    const metricLabel = METRICS.find((m) => m.value === effectiveMetric)?.label ?? 'Volumen';

    return (
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {name}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {points.length} {points.length === 1 ? 'sesión' : 'sesiones'}
        </Text>

        {hasWeight ? (
          <SegmentedControl
            options={METRICS}
            value={metric}
            onChange={setMetric}
            style={styles.segmented}
          />
        ) : null}

        <View style={[styles.chartCard, { backgroundColor: colors.surface }]}>
          <View style={styles.chartHeader}>
            <Text style={[styles.bigValue, { color: colors.text }]}>
              {formatNumber(headlineValue, decimals)}
              <Text style={[styles.bigUnit, { color: colors.textSecondary }]}> kg</Text>
            </Text>
            {scrubbed ? (
              <Text style={[styles.delta, { color: colors.textSecondary }]}>
                {formatDayMonth(parseDate(scrubbed.date))} ·{' '}
                {scrubbed.best_set_weight_kg > 0
                  ? formatSet(scrubbed.best_set_weight_kg, scrubbed.best_set_reps)
                  : `${scrubbed.best_set_reps} reps`}
              </Text>
            ) : points.length > 1 ? (
              <Text style={[styles.delta, { color: deltaPositive ? accent : colors.danger }]}>
                {deltaPositive ? '+' : ''}
                {formatNumber(summary.delta, effectiveMetric === 'volume' ? 0 : 1)} kg en{' '}
                {summary.months} {summary.months === 1 ? 'mes' : 'meses'}
              </Text>
            ) : null}
          </View>
          <LineChart
            data={recentPoints.map((p) => ({
              key: p.workout_id,
              value: metricValue(p, effectiveMetric),
            }))}
            axisLabels={axisLabelsFor(recentPoints)}
            decimals={decimals}
            onScrub={setScrub}
            accessibilityLabel={`${metricLabel} de ${name}: ${formatNumber(
              metricValue(recentPoints[0], effectiveMetric),
              decimals,
            )} kg en la primera sesión y ${formatNumber(summary.current, decimals)} kg en la última`}
          />
        </View>

        <View style={styles.tiles}>
          {(
            [
              { label: '1RM est.', value: summary.bestOrm, highlight: true, show: hasWeight },
              { label: 'Peso máx.', value: summary.bestMax, highlight: false, show: hasWeight },
              { label: 'Vol. sesión', value: summary.lastVolume, highlight: false, show: true },
            ] as const
          )
            .filter((tile) => tile.show)
            .map((tile) => (
              <View
                key={tile.label}
                style={[
                  styles.tile,
                  { backgroundColor: tile.highlight ? colors.primarySoft : colors.surface },
                ]}
              >
                <Text
                  style={[
                    styles.tileLabel,
                    { color: tile.highlight ? accent : colors.textSecondary },
                  ]}
                >
                  {tile.label}
                </Text>
                <Text style={[styles.tileValue, { color: colors.text }]}>
                  {formatNumber(tile.value, tile.label === 'Vol. sesión' ? 0 : 1)} kg
                </Text>
              </View>
            ))}
        </View>

        <View style={styles.tableHeader}>
          <Overline style={styles.colDate}>Sesión</Overline>
          <Overline style={styles.colSet}>Mejor serie</Overline>
          <Overline style={styles.colOrm}>1RM</Overline>
        </View>
        {[...points].reverse().map((p) => (
          <View key={p.workout_id} style={[styles.tableRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.cell, styles.colDate, { color: colors.textSecondary }]}>
              {formatDayMonth(parseDate(p.date))}
            </Text>
            <Text style={[styles.cell, styles.colSet, { color: colors.text }]}>
              {p.best_set_weight_kg > 0
                ? formatSet(p.best_set_weight_kg, p.best_set_reps)
                : `${p.best_set_reps} reps`}
            </Text>
            <Text style={[styles.cell, styles.colOrm, { color: colors.text }]}>
              {p.estimated_1rm_kg > 0 ? formatNumber(p.estimated_1rm_kg, 1) : '—'}
            </Text>
          </View>
        ))}
      </ScrollView>
    );
  })();

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} />
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  title: {
    ...font('700'),
    fontSize: 28,
    letterSpacing: -0.5,
  },
  subtitle: {
    ...font('500'),
    fontSize: 15,
    marginTop: 4,
  },
  segmented: {
    marginTop: 20,
  },
  chartCard: {
    borderRadius: 20,
    padding: 16,
    paddingTop: 18,
    marginTop: 12,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    gap: 8,
  },
  bigValue: {
    ...font('600'),
    fontSize: 32,
    letterSpacing: -0.6,
  },
  bigUnit: {
    ...font('500'),
    fontSize: 15,
  },
  delta: {
    ...font('600'),
    fontSize: 14,
    marginTop: 8,
    flexShrink: 1,
    textAlign: 'right',
  },
  tiles: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  tile: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
  },
  tileLabel: {
    ...font('500'),
    fontSize: 12,
  },
  tileValue: {
    ...font('600'),
    fontSize: 18,
    marginTop: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    marginTop: 24,
    paddingBottom: 10,
  },
  tableRow: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
  },
  cell: {
    ...font('500'),
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  colDate: {
    flex: 1,
  },
  colSet: {
    flex: 1.1,
  },
  colOrm: {
    flex: 0.7,
    textAlign: 'right',
  },
});
