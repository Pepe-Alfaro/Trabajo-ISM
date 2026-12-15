import { Ionicons } from '@expo/vector-icons';
import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

import { BottomSheet } from './BottomSheet';

export type ActionSheetOption = {
  label: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: 'default' | 'danger' | 'primary';
  onPress: () => void;
};

export function ActionSheet({
  visible,
  title,
  options,
  onClose,
}: {
  visible: boolean;
  title?: string;
  options: ActionSheetOption[];
  onClose: () => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const selectedRef = useRef<(() => void) | null>(null);

  const runSelected = () => {
    const action = selectedRef.current;
    selectedRef.current = null;
    action?.();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onExited={runSelected}
      handleGap={14}
      bottomInset={8}
      style={styles.sheet}
    >
      {title ? (
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
      {options.map((option) => {
        const color =
          option.tone === 'danger'
            ? colors.danger
            : option.tone === 'primary'
              ? isDark
                ? colors.primary
                : colors.primaryStrong
              : colors.text;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="button"
            onPress={() => {
              selectedRef.current = option.onPress;
              onClose();
            }}
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: pressed ? colors.surfaceVariant : 'transparent' },
            ]}
          >
            {option.icon ? (
              <View style={[styles.iconTile, { backgroundColor: colors.surfaceVariant }]}>
                <Ionicons name={option.icon} size={20} color={color} />
              </View>
            ) : null}
            <View style={styles.optionText}>
              <Text style={[styles.optionLabel, { color }]}>{option.label}</Text>
              {option.description ? (
                <Text style={[styles.optionDescription, { color: colors.textSecondary }]}>
                  {option.description}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: 12,
  },
  title: {
    ...font('600'),
    fontSize: 17,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
  },
  optionLabel: {
    ...font('600'),
    fontSize: 16,
  },
  optionDescription: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
});
