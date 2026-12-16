import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

export function UnreadBadge({ count }: { count: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.primary }]}>
      <Text style={[styles.text, { color: colors.primaryText }]}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    ...font('700'),
    fontSize: 12,
  },
});
