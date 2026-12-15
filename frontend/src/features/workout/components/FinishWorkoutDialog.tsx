import React, { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, Button } from '@/core/components';
import { formatClock } from '@/core/format';
import { font, useTheme } from '@/core/theme';

export type FinishWorkoutDialogProps = {
  visible: boolean;
  durationSeconds: number;
  completedSetsCount: number;
  incompleteSetsCount: number;
  loading?: boolean;
  onConfirm: () => void;
  onDiscard: () => void;
  onCancel: () => void;
};

export function FinishWorkoutDialog({
  visible,
  durationSeconds,
  completedSetsCount,
  incompleteSetsCount,
  loading = false,
  onConfirm,
  onDiscard,
  onCancel,
}: FinishWorkoutDialogProps): React.JSX.Element {
  const { colors } = useTheme();
  const discardRef = useRef(false);

  const handleExited = () => {
    if (!discardRef.current) return;
    discardRef.current = false;
    onDiscard();
  };

  const hasCompletedSets = completedSetsCount > 0;

  const message = !hasCompletedSets
    ? 'Aún no has completado ninguna serie. Marca al menos una para poder guardar el entreno.'
    : incompleteSetsCount > 0
      ? `Llevas ${formatClock(durationSeconds)}. Las ${incompleteSetsCount} series sin marcar no se guardarán.`
      : `Llevas ${formatClock(durationSeconds)} y has completado todas las series.`;

  return (
    <BottomSheet visible={visible} onClose={onCancel} onExited={handleExited} dismissible={!loading}>
      <Text style={[styles.title, { color: colors.text }]}>¿Terminar entrenamiento?</Text>
      <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

      <View style={styles.stats}>
        <View style={[styles.stat, { backgroundColor: colors.surfaceVariant }]}>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Duración</Text>
          <Text style={[styles.statValue, { color: colors.text }]}>
            {formatClock(durationSeconds)}
          </Text>
        </View>
        <View style={[styles.stat, { backgroundColor: colors.surfaceVariant }]}>
          <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Series</Text>
          <Text style={[styles.statValue, { color: colors.text }]}>
            {completedSetsCount}
            <Text style={{ color: colors.textMuted }}>
              {' / '}
              {completedSetsCount + incompleteSetsCount}
            </Text>
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {hasCompletedSets ? (
          <Button title="Terminar y guardar" loading={loading} onPress={onConfirm} />
        ) : null}
        <Button
          title="Seguir entrenando"
          variant="secondary"
          onPress={onCancel}
          disabled={loading}
        />
        <Button
          title="Descartar entrenamiento"
          variant="dangerGhost"
          onPress={() => {
            discardRef.current = true;
            onCancel();
          }}
          disabled={loading}
          style={styles.discard}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
  },
  message: {
    ...font('400'),
    fontSize: 16,
    lineHeight: 23,
    marginTop: 10,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 20,
    marginBottom: 24,
  },
  stat: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
  },
  statLabel: {
    ...font('500'),
    fontSize: 13,
  },
  statValue: {
    ...font('600'),
    fontSize: 24,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    gap: 12,
  },
  discard: {
    minHeight: 44,
  },
});
