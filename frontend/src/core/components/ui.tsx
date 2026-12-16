import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { font, useTheme } from '@/core/theme';

export function Card({
  children,
  style,
  onPress,
  highlighted = false,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  highlighted?: boolean;
  accessibilityLabel?: string;
}): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  const base: StyleProp<ViewStyle> = [
    {
      backgroundColor: highlighted ? colors.primarySoft : colors.surface,
      borderRadius: borderRadius.lg + 2,
      padding: 20,
    },
    style,
  ];

  if (!onPress) {
    return <View style={base}>{children}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      {children}
    </Pressable>
  );
}

export function Overline({
  children,
  style,
  color,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
  color?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Text style={[styles.overline, { color: color ?? colors.textMuted }, style]}>
      {children}
    </Text>
  );
}

export function LargeTitle({
  title,
  subtitle,
  right,
  style,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.largeTitleRow, style]}>
      <View style={styles.flex}>
        {subtitle ? (
          <Text style={[styles.largeSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
        ) : null}
        <Text style={[styles.largeTitle, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

export function NavBar({
  onBack,
  backIcon = 'chevron-back',
  title,
  left,
  right,
}: {
  onBack?: () => void;
  backIcon?: 'chevron-back' | 'chevron-down' | 'close';
  title?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.navBar}>
      <View style={styles.navSide}>
        {left ??
          (onBack ? (
            <IconButton
              icon={backIcon}
              onPress={onBack}
              accessibilityLabel={backIcon === 'close' ? 'Cerrar' : 'Volver'}
            />
          ) : null)}
      </View>
      {title ? (
        <Text style={[styles.navTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
      ) : (
        <View style={styles.flex} />
      )}
      <View style={[styles.navSide, styles.navRight]}>{right}</View>
    </View>
  );
}

export function TextAction({
  label,
  onPress,
  tone = 'default',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'default' | 'primary' | 'muted' | 'danger';
  disabled?: boolean;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const color = {
    default: colors.text,
    primary: isDark ? colors.primary : colors.primaryStrong,
    muted: colors.textSecondary,
    danger: colors.danger,
  }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      style={({ pressed }) => [styles.textAction, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      <Text style={[styles.textActionLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  filled = false,
  size = 48,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
  filled?: boolean;
  size?: number;
  color?: string;
}): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: borderRadius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: filled ? colors.surfaceVariant : 'transparent',
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
      ]}
    >
      <Ionicons name={icon} size={24} color={color ?? colors.text} />
    </Pressable>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors, borderRadius, isDark } = useTheme();
  return (
    <View
      style={[
        styles.segmented,
        { backgroundColor: colors.surfaceVariant, borderRadius: borderRadius.md },
        style,
      ]}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              {
                borderRadius: borderRadius.sm,
                backgroundColor: selected
                  ? isDark
                    ? colors.surfaceStrong
                    : colors.surface
                  : 'transparent',
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                { color: selected ? colors.text : colors.textMuted },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({
  label,
  tone = 'primary',
}: {
  label: string;
  tone?: 'primary' | 'solid';
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const solid = tone === 'solid';
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: solid ? colors.primary : colors.primarySoft },
      ]}
    >
      <Text
        style={[
          styles.badgeLabel,
          { color: solid ? colors.primaryText : isDark ? colors.primary : colors.primaryStrong },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({
  progress,
  style,
}: {
  progress: number;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  return (
    <View style={[styles.progressTrack, { backgroundColor: colors.surfaceVariant }, style]}>
      <View
        style={[
          styles.progressFill,
          { width: `${clamped * 100}%`, backgroundColor: colors.primary },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overline: {
    ...font('600'),
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  largeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 12,
  },
  largeSubtitle: {
    ...font('500'),
    fontSize: 14,
    marginBottom: 4,
  },
  largeTitle: {
    ...font('700'),
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  navBar: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  navSide: {
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
  },
  navRight: {
    justifyContent: 'flex-end',
    paddingRight: 8,
  },
  navTitle: {
    ...font('600'),
    flex: 1,
    fontSize: 17,
    textAlign: 'center',
  },
  textAction: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  textActionLabel: {
    ...font('600'),
    fontSize: 16,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
  },
  segment: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    ...font('600'),
    fontSize: 14,
  },
  badge: {
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    ...font('700'),
    fontSize: 12,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
});

export function SearchField({
  value,
  onChangeText,
  placeholder = 'Buscar',
  style,
  autoFocus,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  autoFocus?: boolean;
}): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  return (
    <View
      style={[
        searchStyles.box,
        { backgroundColor: colors.surface, borderRadius: borderRadius.md },
        style,
      ]}
    >
      <Ionicons name="search" size={20} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[searchStyles.input, { color: colors.text }]}
        returnKeyType="search"
        autoCorrect={false}
        autoFocus={autoFocus}
        selectionColor={colors.primary}
        accessibilityLabel={placeholder}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Borrar búsqueda"
        >
          <Ionicons name="close-circle" size={20} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const searchStyles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    paddingHorizontal: 16,
    gap: 10,
  },
  input: {
    ...font('400'),
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
});
