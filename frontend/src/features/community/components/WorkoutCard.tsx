import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  formatMinutes,
  formatNumber,
  formatRelativeDays,
  formatTime,
  formatWeight,
  pluralize,
} from '@/core/format';
import { font, useTheme } from '@/core/theme';

import { personName } from '../personName';
import type { GroupFeedWorkout, UserCard } from '../types';
import { PersonLink } from './PersonLink';

export function WorkoutCard({
  workout,
  onPressUser,
}: {
  workout: GroupFeedWorkout;
  onPressUser?: (user: UserCard) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const finishedDate = new Date(workout.finished_at);
  const when = `${formatRelativeDays(finishedDate)} · ${formatTime(finishedDate)}`;
  return (
    <View style={[styles.feedCard, { backgroundColor: colors.surface }]}>
      {onPressUser ? (
        <PersonLink user={workout.user} onPress={onPressUser} size={40}>
          <Text style={[styles.authorName, { color: colors.text }]} numberOfLines={1}>
            {personName(workout.user)}
          </Text>
          <Text style={[styles.feedTime, { color: colors.textMuted }]}>{when}</Text>
        </PersonLink>
      ) : null}

      <View>
        <Text style={[styles.routineTitle, { color: colors.text }]}>
          {workout.routine_name || 'Entreno libre'}
        </Text>
        {onPressUser ? null : (
          <Text style={[styles.feedTime, { color: colors.textMuted }]}>{when}</Text>
        )}
      </View>

      <View style={styles.statsRow}>
        <StatChip icon="time-outline" text={formatMinutes(workout.duration_seconds)} />
        <StatChip
          icon="layers-outline"
          text={pluralize(workout.completed_sets, 'serie', 'series')}
        />
        <StatChip icon="barbell-outline" text={`${formatNumber(workout.total_volume_kg, 0)} kg`} />
      </View>

      {workout.exercises.length > 0 ? (
        <View style={[styles.exercisesBox, { borderTopColor: colors.border }]}>
          {workout.exercises.map((ex, index) => (
            <View key={index} style={styles.exerciseRow}>
              <View style={styles.exerciseMain}>
                <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={1}>
                  {ex.name}
                </Text>
                <Text style={[styles.exerciseMeta, { color: colors.textMuted }]}>
                  {ex.muscle_group.name}
                </Text>
              </View>
              <Text style={[styles.exerciseStats, { color: colors.textSecondary }]}>
                {pluralize(ex.completed_sets, 'serie', 'series')}
                {ex.max_weight_kg > 0 ? ` · máx ${formatWeight(ex.max_weight_kg)} kg` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function StatChip({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.statChip, { backgroundColor: colors.surfaceVariant }]}>
      <Ionicons name={icon} size={13} color={colors.textSecondary} />
      <Text style={[styles.statText, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  feedCard: {
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  authorName: {
    ...font('600'),
    fontSize: 15,
  },
  feedTime: {
    ...font('400'),
    fontSize: 12,
  },
  routineTitle: {
    ...font('700'),
    fontSize: 17,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statText: {
    ...font('500'),
    fontSize: 12,
  },
  exercisesBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  exerciseMain: {
    flex: 1,
  },
  exerciseName: {
    ...font('500'),
    fontSize: 14,
  },
  exerciseMeta: {
    ...font('400'),
    fontSize: 12,
  },
  exerciseStats: {
    ...font('500'),
    fontSize: 13,
  },
});
