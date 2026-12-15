import { useCallback, useEffect, useRef, useState } from 'react';

import { isApiError } from '@/core/api';
import { useToast } from '@/core/components';
import { haptics } from '@/core/haptics';
import { loadSharedWorkout, useWorkoutStore } from '@/features/workout/store';

import { acceptInvite, cancelInvite, listInvites, rejectInvite, sendInvite } from '../api';
import type { PartnerCandidate, WorkoutInvite } from '../types';

const RECEIVED_POLL_MS = 8_000;
const SENT_POLL_MS = 4_000;

export type UseWorkoutInvitesResult = {
  incomingInvite: WorkoutInvite | null;
  sentInvite: WorkoutInvite | null;
  busy: 'accept' | 'reject' | null;
  inviteFriend: (candidate: PartnerCandidate) => Promise<boolean>;
  cancelSentInvite: () => Promise<void>;
  acceptIncoming: (discardActive: boolean) => Promise<void>;
  rejectIncoming: () => Promise<void>;
  postponeIncoming: () => void;
};

export function useWorkoutInvites({
  onSessionStarted,
}: {
  onSessionStarted: (sessionId: string | null) => void;
}): UseWorkoutInvitesResult {
  const { showToast } = useToast();
  const workoutId = useWorkoutStore((state) => state.workoutId);
  const [received, setReceived] = useState<WorkoutInvite[]>([]);
  const [laterIds, setLaterIds] = useState<Set<string>>(new Set());
  const [sentInvite, setSentInvite] = useState<WorkoutInvite | null>(null);
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null);
  const onSessionStartedRef = useRef(onSessionStarted);
  onSessionStartedRef.current = onSessionStarted;

  const reloadReceived = useCallback(async () => {
    try {
      setReceived(await listInvites('received'));
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    void reloadReceived();
    const id = setInterval(() => void reloadReceived(), RECEIVED_POLL_MS);
    return () => clearInterval(id);
  }, [reloadReceived]);

  useEffect(() => {
    if (!workoutId) {
      setSentInvite(null);
      return;
    }
    listInvites('sent')
      .then((items) => {
        const pending = items.find((item) => item.status === 'pending');
        if (pending) setSentInvite(pending);
      })
      .catch(() => undefined);
  }, [workoutId]);

  const sentId = sentInvite?.status === 'pending' ? sentInvite.id : null;

  useEffect(() => {
    if (!sentId) return;
    const check = async () => {
      try {
        const items = await listInvites('sent');
        const current = items.find((item) => item.id === sentId);
        if (current?.status === 'pending') return;
        setSentInvite(null);
        if (!current) {
          showToast({ message: 'La invitación ha caducado', type: 'info' });
        } else if (current.status === 'accepted') {
          onSessionStartedRef.current(null);
        } else if (current.status === 'rejected') {
          showToast({ message: `@${current.to.username} no puede entrenar ahora`, type: 'info' });
        } else {
          showToast({ message: `La invitación a @${current.to.username} ha caducado`, type: 'info' });
        }
      } catch {
        return;
      }
    };
    const id = setInterval(() => void check(), SENT_POLL_MS);
    return () => clearInterval(id);
  }, [sentId, showToast]);

  const inviteFriend = useCallback(
    async (candidate: PartnerCandidate) => {
      try {
        const invite = await sendInvite(candidate.user_id);
        setSentInvite(invite);
        return true;
      } catch (err) {
        showToast({
          message: isApiError(err) ? err.message : 'No se pudo enviar la invitación',
          type: 'error',
        });
        return false;
      }
    },
    [showToast],
  );

  const cancelSentInvite = useCallback(async () => {
    if (!sentInvite) return;
    const invite = sentInvite;
    setSentInvite(null);
    try {
      await cancelInvite(invite.id);
    } catch {
      return;
    }
  }, [sentInvite]);

  const incomingInvite = received.find((item) => !laterIds.has(item.id)) ?? null;

  const postponeIncoming = useCallback(() => {
    if (!incomingInvite) return;
    setLaterIds((prev) => new Set(prev).add(incomingInvite.id));
  }, [incomingInvite]);

  const acceptIncoming = useCallback(
    async (discardActive: boolean) => {
      if (!incomingInvite || busy) return;
      setBusy('accept');
      try {
        const res = await acceptInvite(incomingInvite.id, discardActive);
        loadSharedWorkout(res.workout, {
          userId: res.partner.user_id,
          username: res.partner.username,
        });
        onSessionStartedRef.current(res.shared_session_id);
        haptics.success();
        showToast({ message: `Entrenando con @${res.partner.username}`, type: 'success' });
        setReceived((prev) => prev.filter((item) => item.id !== incomingInvite.id));
      } catch (err) {
        showToast({
          message:
            isApiError(err) && err.code === 'ACTIVE_WORKOUT_EXISTS'
              ? 'Tienes un entreno en curso. Vuelve a intentarlo para descartarlo.'
              : isApiError(err)
                ? err.message
                : 'No se pudo aceptar la invitación',
          type: 'error',
        });
        if (!(isApiError(err) && err.code === 'ACTIVE_WORKOUT_EXISTS')) {
          setLaterIds((prev) => new Set(prev).add(incomingInvite.id));
        }
        await reloadReceived();
      } finally {
        setBusy(null);
      }
    },
    [busy, incomingInvite, reloadReceived, showToast],
  );

  const rejectIncoming = useCallback(async () => {
    if (!incomingInvite || busy) return;
    setBusy('reject');
    try {
      await rejectInvite(incomingInvite.id);
    } catch {
      setLaterIds((prev) => new Set(prev).add(incomingInvite.id));
    } finally {
      setBusy(null);
      await reloadReceived();
    }
  }, [busy, incomingInvite, reloadReceived]);

  return {
    incomingInvite,
    sentInvite,
    busy,
    inviteFriend,
    cancelSentInvite,
    acceptIncoming,
    rejectIncoming,
    postponeIncoming,
  };
}
