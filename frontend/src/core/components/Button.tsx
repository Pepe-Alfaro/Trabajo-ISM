import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { font, useTheme } from '@/core/theme';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'dangerGhost' | 'destructive' | 'ghost' | 'outline';
  size?: 'md' | 'lg';
  loading?: boolean;
  loadingTitle?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: React.ReactNode;
  testID?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading = false,
  loadingTitle,
  disabled = false,
  style,
  icon,
  testID,
}: ButtonProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  const isDisabled = disabled || loading;

  const backgroundColor = {
    primary: colors.primary,
    secondary: colors.surfaceVariant,
    danger: colors.dangerSoft,
    dangerGhost: 'transparent',
    destructive: colors.danger,
    ghost: 'transparent',
    outline: 'transparent',
  }[variant];

  const textColor = {
    primary: colors.primaryText,
    secondary: colors.text,
    danger: colors.danger,
    dangerGhost: colors.danger,
    destructive: colors.dangerText,
    ghost: colors.textSecondary,
    outline: colors.text,
  }[variant];

  const label = loading && loadingTitle ? loadingTitle : title;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: size === 'lg' ? 56 : 44,
          paddingHorizontal: size === 'lg' ? 20 : 16,
          backgroundColor,
          borderRadius: size === 'lg' ? borderRadius.lg : borderRadius.sm + 2,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: colors.border,
          opacity: loading ? 0.75 : isDisabled ? 0.45 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.97 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator size="small" color={textColor} style={styles.icon} />
        ) : icon ? (
          <View style={styles.icon}>{icon}</View>
        ) : null}
        {loading && !loadingTitle ? null : (
          <Text
            style={[styles.text, { color: textColor, fontSize: size === 'lg' ? 17 : 15 }]}
            numberOfLines={1}
          >
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: 10,
  },
  text: {
    ...font('600'),
  },
});
