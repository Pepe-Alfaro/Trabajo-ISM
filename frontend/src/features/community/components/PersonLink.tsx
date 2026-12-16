import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/core/auth';
import { UserAvatar } from '@/core/components';

import type { UserCard } from '../types';

export function PersonLink({
  user,
  size,
  onPress,
  children,
}: {
  user: UserCard;
  size: number;
  onPress: (user: UserCard) => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  const { user: currentUser } = useAuth();
  const name = user.display_name || user.username;
  const content = (
    <>
      <UserAvatar name={name} url={user.avatar_url} size={size} />
      {children ? <View style={styles.text}>{children}</View> : null}
    </>
  );
  const style = [styles.row, children ? styles.fill : null];
  if (user.user_id === currentUser?.id) return <View style={style}>{content}</View>;
  return (
    <Pressable
      onPress={() => onPress(user)}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${name}`}
      hitSlop={Math.max(0, (44 - size) / 2)}
      style={({ pressed }) => [style, { opacity: pressed ? 0.6 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fill: {
    flexGrow: 1,
    flexShrink: 1,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
