import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { UserAvatar } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import type { UserCard } from '../types';

export function FriendChecklist({
  people,
  selected,
  onToggle,
}: {
  people: (UserCard & { invited?: boolean })[];
  selected: ReadonlySet<string>;
  onToggle: (userId: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View>
      {people.map((person) => {
        const checked = selected.has(person.user_id);
        return (
          <Pressable
            key={person.user_id}
            onPress={() => onToggle(person.user_id)}
            disabled={person.invited}
            accessibilityRole="checkbox"
            accessibilityLabel={person.display_name || `@${person.username}`}
            accessibilityState={{ checked, disabled: person.invited }}
            style={styles.row}
          >
            <UserAvatar name={person.display_name || person.username} url={person.avatar_url} size={44} />
            <View style={styles.text}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {person.display_name || `@${person.username}`}
              </Text>
              {person.display_name ? (
                <Text style={[styles.username, { color: colors.textSecondary }]} numberOfLines={1}>
                  @{person.username}
                </Text>
              ) : null}
            </View>
            {person.invited ? (
              <Text style={[styles.username, { color: colors.textMuted }]}>Invitado</Text>
            ) : (
              <View
                style={[
                  styles.check,
                  {
                    borderColor: checked ? colors.primary : colors.surfaceStrong,
                    backgroundColor: checked ? colors.primary : 'transparent',
                  },
                ]}
              >
                {checked ? <Ionicons name="checkmark" size={17} color={colors.primaryText} /> : null}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
  },
  text: {
    flex: 1,
  },
  name: {
    ...font('600'),
    fontSize: 16,
  },
  username: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
