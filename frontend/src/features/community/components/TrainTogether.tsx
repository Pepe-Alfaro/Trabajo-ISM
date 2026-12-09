import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { font, useTheme } from '@/core/theme';

import { useOptionalCommunity } from '../CommunityContext';
import { InviteFriendSheet } from './InviteSheets';

export function InviteFriendButton({ routineName }: { routineName: string | null }): React.JSX.Element | null {
  const community = useOptionalCommunity();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  if (!community) return null;
  const sharing = community.session !== null && community.session.partner_status === 'training';
  if (sharing || community.sentInvite) return null;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: colors.surfaceVariant, transform: [{ scale: pressed ? 0.97 : 1 }] },
        ]}
      >
        <Ionicons name="person-add-outline" size={15} color={colors.text} />
        <Text style={[styles.pillText, { color: colors.text }]}>Invitar amigo</Text>
      </Pressable>
      <InviteFriendSheet
        visible={open}
        routineName={routineName}
        onClose={() => setOpen(false)}
        onSelect={(candidate) => {
          setOpen(false);
          void community.inviteFriend(candidate);
        }}
      />
    </>
  );
}

export function PendingInviteCard(): React.JSX.Element | null {
  const community = useOptionalCommunity();
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(0.4)).current;
  const invite = community?.sentInvite ?? null;

  useEffect(() => {
    if (!invite) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [invite, pulse]);

  if (!community || !invite) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} accessibilityLiveRegion="polite">
      <View style={[styles.avatar, { backgroundColor: colors.surfaceStrong }]}>
        <Text style={[styles.avatarText, { color: colors.text }]}>
          {invite.to.username.charAt(0).toUpperCase()}
        </Text>
        <Animated.View style={[styles.dot, { backgroundColor: colors.primary, opacity: pulse }]} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.overline, { color: colors.textMuted }]}>Invitación enviada</Text>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          Esperando a @{invite.to.username}
        </Text>
      </View>
      <Pressable
        onPress={() => void community.cancelSentInvite()}
        accessibilityRole="button"
        accessibilityLabel="Cancelar invitación"
        hitSlop={6}
        style={styles.cancel}
      >
        <Text style={[styles.cancelText, { color: colors.textSecondary }]}>Cancelar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: {
    ...font('600'),
    fontSize: 13,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 18,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...font('700'),
    fontSize: 18,
  },
  dot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  text: {
    flex: 1,
  },
  overline: {
    ...font('600'),
    fontSize: 12,
  },
  title: {
    ...font('600'),
    fontSize: 16,
    marginTop: 1,
  },
  cancel: {
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  cancelText: {
    ...font('600'),
    fontSize: 14,
  },
});
