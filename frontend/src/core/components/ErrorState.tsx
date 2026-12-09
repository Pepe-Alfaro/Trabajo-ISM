import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

import { Button } from './Button';

export interface ErrorStateProps {
  message: string;
  title?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  message,
  title = 'Algo ha fallado',
  onRetry,
  retryLabel = 'Reintentar',
}: ErrorStateProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.tile, { backgroundColor: colors.dangerSoft, borderRadius: borderRadius.lg }]}>
        <Text style={[styles.mark, { color: colors.danger }]}>!</Text>
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
      {onRetry ? (
        <Button title={retryLabel} onPress={onRetry} size="md" style={styles.action} />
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
  mark: {
    ...font('800'),
    fontSize: 30,
  },
  title: {
    ...font('600'),
    fontSize: 20,
    textAlign: 'center',
    marginBottom: 12,
  },
  message: {
    ...font('400'),
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  action: {
    marginTop: 24,
  },
});
