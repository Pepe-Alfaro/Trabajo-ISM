import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/core/components';
import { useTheme } from '@/core/theme';

import { formatElapsedTime } from '../utils';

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
  const { colors, spacing, borderRadius } = useTheme();
  const hasCompletedSets = completedSetsCount > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={loading ? undefined : onCancel} />
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: borderRadius.lg,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]}>Finalizar entrenamiento</Text>

          <View
            style={[
              styles.statsBox,
              {
                backgroundColor: colors.surfaceVariant,
                borderRadius: borderRadius.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Duración</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {formatElapsedTime(durationSeconds)}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                Series completadas
              </Text>
              <Text style={[styles.statValue, { color: colors.success }]}>
                {completedSetsCount}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                Series sin completar
              </Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {incompleteSetsCount}
              </Text>
            </View>
          </View>

          {!hasCompletedSets ? (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor: `${colors.danger}18`,
                  borderRadius: borderRadius.sm,
                  padding: spacing.sm,
                },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
              <Text style={[styles.noticeText, { color: colors.danger }]}>
                No has registrado ninguna serie
              </Text>
            </View>
          ) : incompleteSetsCount > 0 ? (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor: `${colors.warning}18`,
                  borderRadius: borderRadius.sm,
                  padding: spacing.sm,
                },
              ]}
            >
              <Ionicons name="information-circle-outline" size={18} color={colors.warning} />
              <Text style={[styles.noticeText, { color: colors.textSecondary }]}>
                Las series sin marcar no se guardarán
              </Text>
            </View>
          ) : null}

          <View style={[styles.actions, { gap: spacing.sm }]}>
            {hasCompletedSets ? (
              <Button
                title="Confirmar"
                variant="primary"
                loading={loading}
                onPress={onConfirm}
              />
            ) : (
              <Button
                title="Descartar"
                variant="danger"
                loading={loading}
                onPress={onDiscard}
              />
            )}

            <Button
              title="Cancelar"
              variant="secondary"
              disabled={loading}
              onPress={onCancel}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 380,
    borderWidth: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  statsBox: {},
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statLabel: {
    fontSize: 14,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  actions: {
    marginTop: 4,
  },
});
