import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Screen } from '@/core/components';
import { useTheme } from '@/core/theme';

import type { FinishWorkoutResponse } from '../types';
import { formatElapsedTime, formatWeight } from '../utils';

export type WorkoutSummaryScreenProps = {
  summary: FinishWorkoutResponse;
  routineName?: string | null;
  onViewHistory: () => void;
  onDone: () => void;
};

export function WorkoutSummaryScreen({
  summary,
  routineName,
  onViewHistory,
  onDone,
}: WorkoutSummaryScreenProps): React.JSX.Element {
  const { colors, spacing, borderRadius } = useTheme();

  return (
    <Screen scroll contentContainerStyle={[styles.container, { padding: spacing.lg, gap: spacing.lg }]}>
      <View style={[styles.hero, { gap: spacing.sm }]}>
        <View
          style={[
            styles.badgeCircle,
            {
              backgroundColor: `${colors.success}20`,
              borderRadius: borderRadius.full,
            },
          ]}
        >
          <Ionicons name="checkmark-circle" size={48} color={colors.success} />
        </View>
        <Text style={[styles.title, { color: colors.text }]}>¡Entrenamiento completado!</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {routineName ?? 'Entrenamiento libre'}
        </Text>
        {summary.is_shared ? (
          <View
            style={[
              styles.sharedChip,
              {
                backgroundColor: colors.chipBackground,
                borderRadius: borderRadius.full,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
              },
            ]}
          >
            <Ionicons name="people-outline" size={14} color={colors.chipText} />
            <Text style={[styles.sharedText, { color: colors.chipText }]}>
              Sesión compartida
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.grid, { gap: spacing.sm }]}>
        <SummaryStatCard
          icon="time-outline"
          label="Duración"
          value={formatElapsedTime(summary.duration_seconds)}
        />
        <SummaryStatCard
          icon="barbell-outline"
          label="Volumen total"
          value={`${formatWeight(summary.total_volume_kg)} kg`}
        />
        <SummaryStatCard
          icon="layers-outline"
          label="Series"
          value={String(summary.completed_sets)}
        />
        <SummaryStatCard
          icon="fitness-outline"
          label="Ejercicios"
          value={String(summary.exercise_count)}
        />
      </View>

      <View style={[styles.actions, { gap: spacing.sm }]}>
        <Button title="Ver en historial" variant="primary" onPress={onViewHistory} />
        <Button title="Volver a rutinas" variant="secondary" onPress={onDone} />
      </View>
    </Screen>
  );
}

type SummaryStatCardProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
};

function SummaryStatCard({ icon, label, value }: SummaryStatCardProps): React.JSX.Element {
  const { colors, spacing, borderRadius } = useTheme();

  return (
    <View
      style={[
        styles.statCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          gap: spacing.xs,
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
  },
  badgeCircle: {
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
  },
  sharedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  sharedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    borderWidth: 1,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  actions: {
    marginTop: 8,
  },
});
