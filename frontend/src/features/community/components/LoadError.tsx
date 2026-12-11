import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

import { PillButton } from './PersonRow';

export function LoadError({
  message = 'No se ha podido cargar.',
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline-outline" size={20} color={colors.textMuted} />
      <Text style={[styles.text, { color: colors.textSecondary }]}>{message}</Text>
      <PillButton label="Reintentar" tone="neutral" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
  },
  text: {
    ...font('400'),
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
});
