import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Screen } from '@/core/components';
import { formatClock, formatDayMonth, formatNumber, formatSet, weekdayName } from '@/core/format';
import { useBottomSpace, useCountUp } from '@/core/hooks';
import { font, useTheme } from '@/core/theme';

import type { FinishWorkoutResponse } from '../types';

export type WorkoutSummaryScreenProps = {
  summary: FinishWorkoutResponse;
  routineName?: string | null;
  totalSets?: number;
  partnerName?: string | null;
  onViewHistory: () => void;
  onDone: () => void;
};

export function WorkoutSummaryScreen({
  summary,
  routineName,
  totalSets,
  partnerName,
  onViewHistory,
  onDone,
}: WorkoutSummaryScreenProps): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const bottomSpace = useBottomSpace();
  const today = new Date();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const duration = useCountUp(summary.duration_seconds);
  const volume = useCountUp(summary.total_volume_kg);
  const sets = useCountUp(summary.completed_sets);
  const exercises = useCountUp(summary.exercise_count);

  const tiles = [
    { label: 'Duración', value: formatClock(Math.round(duration)), unit: null, highlight: false },
    {
      label: 'Volumen',
      value: formatNumber(volume, 0),
      unit: 'kg',
      highlight: false,
    },
    {
      label: 'Series',
      value: String(Math.round(sets)),
      unit: totalSets && totalSets > summary.completed_sets ? `/ ${totalSets}` : null,
      highlight: false,
    },
    {
      label: 'Ejercicios',
      value: String(Math.round(exercises)),
      unit: null,
      highlight: true,
    },
  ];

  return (
    <Screen>
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={styles.content}
      >
        <View style={[styles.checkTile, { backgroundColor: colors.primary }]}>
          <Ionicons name="checkmark" size={30} color={colors.primaryText} />
        </View>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          Entreno completado
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {routineName ?? 'Entreno libre'} · {weekdayName(today)} {formatDayMonth(today)}
        </Text>

        <View style={styles.grid}>
          {tiles.map((tile) => (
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
                {tile.value}
                {tile.unit ? (
                  <Text style={[styles.tileUnit, { color: colors.textMuted }]}> {tile.unit}</Text>
                ) : null}
              </Text>
            </View>
          ))}
        </View>

        {summary.records && summary.records.length > 0 ? (
          <View style={[styles.records, { backgroundColor: colors.primarySoft }]}>
            {summary.records.map((record) => (
              <Text
                key={record.exercise_id}
                style={[styles.recordText, { color: colors.text }]}
                numberOfLines={2}
              >
                <Text style={[styles.recordLabel, { color: accent }]}>Nuevo PR</Text> en{' '}
                {record.exercise_name}: {formatSet(record.weight_kg, record.reps)}
              </Text>
            ))}
          </View>
        ) : null}

        {summary.is_shared ? (
          <View style={[styles.shared, { backgroundColor: colors.surface }]}>
            <Ionicons name="people-outline" size={20} color={accent} />
            <Text style={[styles.sharedText, { color: colors.text }]}>
              {partnerName ? `Entrenado con @${partnerName}` : 'Sesión compartida'}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: bottomSpace }]}>
        <Button title="Listo" onPress={onDone} />
        <Button title="Ver en historial" variant="secondary" onPress={onViewHistory} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 24,
  },
  checkTile: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    ...font('700'),
    fontSize: 30,
    letterSpacing: -0.6,
  },
  subtitle: {
    ...font('500'),
    fontSize: 15,
    marginTop: 6,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 28,
  },
  tile: {
    width: '48.8%',
    flexGrow: 1,
    borderRadius: 18,
    padding: 16,
  },
  tileLabel: {
    ...font('500'),
    fontSize: 13,
  },
  tileValue: {
    ...font('600'),
    fontSize: 28,
    letterSpacing: -0.5,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  tileUnit: {
    ...font('500'),
    fontSize: 15,
  },
  records: {
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
    gap: 8,
  },
  recordText: {
    ...font('500'),
    fontSize: 15,
    lineHeight: 21,
  },
  recordLabel: {
    ...font('700'),
  },
  shared: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    padding: 16,
    marginTop: 12,
  },
  sharedText: {
    ...font('600'),
    fontSize: 15,
  },
  footer: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    paddingTop: 8,
    gap: 12,
  },
});
