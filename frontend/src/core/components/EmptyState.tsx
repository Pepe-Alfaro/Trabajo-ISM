import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

import { Button } from './Button';

export interface EmptyStateProps {
  icon?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: 'primary' | 'secondary';
}

function resolveIconName(icon?: string): keyof typeof Ionicons.glyphMap {
  if (icon && icon in Ionicons.glyphMap) {
    return icon as keyof typeof Ionicons.glyphMap;
  }
  return 'albums-outline';
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  actionVariant = 'secondary',
}: EmptyStateProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.tile, { backgroundColor: colors.surface, borderRadius: borderRadius.lg }]}>
        <Ionicons name={resolveIconName(icon)} size={28} color={colors.textMuted} />
      </View>
      {title ? <Text style={[styles.title, { color: colors.text }]}>{title}</Text> : null}
      {message ? (
        <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          variant={actionVariant}
          size="md"
          style={styles.action}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingVertical: 32,
  },
  tile: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    ...font('600'),
    fontSize: 20,
    textAlign: 'center',
  },
  message: {
    marginTop: 12,
    ...font('400'),
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  action: {
    marginTop: 24,
  },
});
