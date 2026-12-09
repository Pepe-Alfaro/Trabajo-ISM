import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { font, useTheme } from '@/core/theme';

import { useOptionalCommunity } from '../CommunityContext';

export function VisibilityToggle(): React.JSX.Element | null {
  const { colors } = useTheme();
  const community = useOptionalCommunity();
  if (!community) return null;
  const { isVisible, visibilityBusy, toggleVisibility } = community;
  const tint = isVisible ? colors.primaryStrong : colors.textSecondary;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isVisible }}
      accessibilityLabel="Visible en el gimnasio"
      onPress={() => void toggleVisibility()}
      disabled={visibilityBusy}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: isVisible ? colors.primarySoft : colors.surfaceVariant,
          borderColor: isVisible ? colors.primary : 'transparent',
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
      ]}
    >
      {visibilityBusy ? (
        <ActivityIndicator size="small" color={tint} />
      ) : (
        <Ionicons name={isVisible ? 'radio' : 'radio-outline'} size={16} color={tint} />
      )}
      <Text style={[styles.label, { color: tint }]}>{isVisible ? 'Visible' : 'No visible'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
  },
  label: {
    ...font('600'),
    fontSize: 13,
  },
});
