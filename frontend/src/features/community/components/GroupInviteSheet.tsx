import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native';

import { isApiError } from '@/core/api';
import { Button, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { inviteToGroup, listGroupCandidates } from '../groupsApi';
import type { GroupCandidate } from '../types';
import { FriendChecklist } from './FriendChecklist';
import { LoadError } from './LoadError';
import { Sheet } from './SocialPopups';

export function GroupInviteSheet({
  groupId,
  visible,
  onClose,
}: {
  groupId: string;
  visible: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [candidates, setCandidates] = useState<GroupCandidate[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setCandidates(null);
    setFailed(false);
    setSelected(new Set());
    listGroupCandidates(groupId)
      .then((people) => active && setCandidates(people))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [visible, groupId, attempt]);

  const toggle = (userId: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(userId)) next.add(userId);
      return next;
    });

  const send = async () => {
    setSending(true);
    try {
      await inviteToGroup(groupId, [...selected]);
      showToast({
        message: selected.size === 1 ? 'Invitación enviada' : 'Invitaciones enviadas',
        type: 'success',
      });
      onClose();
    } catch (error) {
      showToast({
        message: isApiError(error) ? error.message : 'No se pudo invitar',
        type: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={<Text style={[styles.title, { color: colors.text }]}>Invitar amigos</Text>}
    >
      {failed ? (
        <LoadError onRetry={() => setAttempt((n) => n + 1)} />
      ) : candidates === null ? (
        <ActivityIndicator color={colors.primary} style={styles.state} />
      ) : candidates.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>
          No te quedan amigos por invitar
        </Text>
      ) : (
        <>
          <ScrollView style={styles.list} alwaysBounceVertical={false}>
            <FriendChecklist people={candidates} selected={selected} onToggle={toggle} />
          </ScrollView>
          <Button
            title="Invitar"
            onPress={() => void send()}
            disabled={selected.size === 0}
            loading={sending}
          />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...font('700'),
    fontSize: 22,
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  list: {
    maxHeight: 380,
    marginBottom: 16,
  },
  state: {
    paddingVertical: 32,
  },
  empty: {
    ...font('400'),
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 28,
  },
});
