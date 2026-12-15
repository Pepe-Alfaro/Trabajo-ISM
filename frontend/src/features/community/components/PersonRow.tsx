import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { UserAvatar } from '@/core/components';
import { font, useTheme } from '@/core/theme';

export type PersonStatus = 'training' | 'visible' | 'offline';

export function PersonRow({
  name,
  username,
  avatarUrl,
  status = 'offline',
  meta,
  right,
  onPress,
  first = false,
}: {
  name: string | null;
  username: string;
  avatarUrl?: string | null;
  status?: PersonStatus;
  meta: string;
  right?: React.ReactNode;
  onPress?: () => void;
  first?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [pressed, setPressed] = useState(false);
  const dotColor =
    status === 'training' ? colors.success : status === 'visible' ? colors.primary : null;

  return (
    <View
      style={[
        styles.row,
        {
          borderTopColor: colors.border,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          backgroundColor: pressed ? colors.surfaceVariant : 'transparent',
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole={onPress ? 'button' : 'text'}
        accessibilityLabel={`${name || `@${username}`}, ${meta}`}
        style={styles.main}
      >
        <View>
          <UserAvatar name={name || username} url={avatarUrl} size={44} />
          {dotColor ? (
            <View style={[styles.dot, { backgroundColor: dotColor, borderColor: colors.surface }]} />
          ) : null}
        </View>
        <View style={styles.text}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {name || `@${username}`}
          </Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </Pressable>
      {right}
    </View>
  );
}

export function PillButton({
  label,
  onPress,
  tone = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'neutral';
  disabled?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const primary = tone === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: primary ? colors.primary : colors.surfaceStrong,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <Text style={[styles.pillText, { color: primary ? colors.primaryText : colors.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
  },
  text: {
    flex: 1,
  },
  name: {
    ...font('600'),
    fontSize: 16,
  },
  meta: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  pill: {
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    ...font('600'),
    fontSize: 13,
  },
});
