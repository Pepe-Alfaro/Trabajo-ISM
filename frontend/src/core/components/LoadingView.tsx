import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

export interface LoadingViewProps {
  message?: string;
}

export function LoadingView({ message }: LoadingViewProps): React.JSX.Element {
  const { colors, spacing } = useTheme();

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.primary} />
      {message ? (
        <Text style={[styles.message, { color: colors.textSecondary, marginTop: spacing.md }]}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  message: {
    ...font('500'),
    fontSize: 14,
    textAlign: 'center',
  },
});
