import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import { isApiError } from '@/core/api';
import { useToast } from '@/core/components';
import { setSharedPartner, useWorkoutStore } from '@/features/workout/store';

import { acceptRequest, getVisibility, listRequests, rejectRequest } from './api';
import { IncomingInviteSheet } from './components/InviteSheets';
import { IncomingRequestSheet, PartnerJoinedSheet } from './components/SocialPopups';
import { useIncomingRequests } from './hooks/useIncomingRequests';
import { useSharedSession } from './hooks/useSharedSession';
import { useWorkoutInvites } from './hooks/useWorkoutInvites';
import type { PartnerCandidate, SharedSession, TrainingRequestItem, WorkoutInvite } from './types';

const SENT_POLL_MS = 8_000;

type CommunityContextValue = {
  isVisible: boolean;
  setVisible: (visible: boolean) => void;
  incomingCount: number;
  incomingRequests: TrainingRequestItem[];
  reloadIncomingRequests: () => Promise<void>;
  session: SharedSession | null;
  refreshSession: () => Promise<SharedSession | null>;
  leaveSession: () => Promise<void>;
  dismissSession: () => void;
  markAcceptedByMe: (sessionId: string) => void;
  sentInvite: WorkoutInvite | null;
  inviteFriend: (candidate: PartnerCandidate) => Promise<boolean>;
  cancelSentInvite: () => Promise<void>;
};

const CommunityContext = createContext<CommunityContextValue | null>(null);

export function CommunityProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const { showToast } = useToast();
  const [isVisible, setIsVisible] = useState(false);
  const workoutId = useWorkoutStore((state) => state.workoutId);
  const { count, requests, reload } = useIncomingRequests(isVisible);
  const { session, refresh, leave, dismiss } = useSharedSession();

  const [laterIds, setLaterIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null);
  const [joinedPartner, setJoinedPartner] = useState<string | null>(null);
  const knownSessionRef = useRef<string | null>(null);
  const acceptedByMeRef = useRef<Set<string>>(new Set());
  const pendingSentRef = useRef<Map<string, string>>(new Map());

  const invites = useWorkoutInvites({
    onSessionStarted: (sessionId) => {
      if (sessionId) acceptedByMeRef.current.add(sessionId);
      void refresh();
    },
  });

  const syncInitialVisibility = useCallback(async () => {
    try {
      const status = await getVisibility();
      setIsVisible(status.visible);
    } catch {
      setIsVisible(false);
    }
  }, []);

  useEffect(() => {
    void syncInitialVisibility();
  }, [syncInitialVisibility, workoutId]);

  useEffect(() => {
    if (!session) return;
    if (knownSessionRef.current === session.id) return;
    knownSessionRef.current = session.id;
    if (acceptedByMeRef.current.has(session.id)) return;
    if (session.partner_status === 'training') setJoinedPartner(session.partner.username);
  }, [session]);

  useEffect(() => {
    if (!isVisible) {
      pendingSentRef.current = new Map();
      return;
    }
    const check = async () => {
      try {
        const sent = await listRequests('sent');
        const next = new Map<string, string>();
        for (const item of sent) {
          const tracked = pendingSentRef.current.get(item.id);
          if (item.status === 'pending') {
            next.set(item.id, item.to.username);
          } else if (tracked && item.status === 'rejected') {
            showToast({ message: `@${tracked} no puede entrenar ahora`, type: 'info' });
          } else if (tracked && item.status === 'accepted') {
            void refresh();
          }
        }
        pendingSentRef.current = next;
      } catch {
        return;
      }
    };
    void check();
    const intervalId = setInterval(() => void check(), SENT_POLL_MS);
    return () => clearInterval(intervalId);
  }, [isVisible, refresh, showToast]);

  const popupRequest =
    session && session.partner_status === 'training'
      ? null
      : (requests.find((item) => !laterIds.has(item.id)) ?? null);

  const handleLater = () => {
    if (!popupRequest) return;
    setLaterIds((prev) => new Set(prev).add(popupRequest.id));
  };

  const handleAccept = async () => {
    if (!popupRequest || busy) return;
    setBusy('accept');
    try {
      const res = await acceptRequest(popupRequest.id);
      acceptedByMeRef.current.add(res.shared_session_id);
      setSharedPartner({ userId: res.partner.user_id, username: res.partner.username });
      showToast({ message: `Entrenando con @${res.partner.username}`, type: 'success' });
      await Promise.all([refresh(), reload()]);
    } catch (err) {
      showToast({
        message:
          isApiError(err) && err.status === 409
            ? 'La solicitud ya no está disponible'
            : 'No se pudo aceptar la solicitud.',
        type: 'error',
      });
      setLaterIds((prev) => new Set(prev).add(popupRequest.id));
      await reload();
    } finally {
      setBusy(null);
    }
  };

  const handleReject = async () => {
    if (!popupRequest || busy) return;
    setBusy('reject');
    try {
      await rejectRequest(popupRequest.id);
    } catch {
      setLaterIds((prev) => new Set(prev).add(popupRequest.id));
    } finally {
      setBusy(null);
      await reload();
    }
  };

  const markAcceptedByMe = useCallback((sessionId: string) => {
    acceptedByMeRef.current.add(sessionId);
  }, []);

  return (
    <CommunityContext.Provider
      value={{
        isVisible,
        setVisible: setIsVisible,
        incomingCount: count,
        incomingRequests: requests,
        reloadIncomingRequests: reload,
        session,
        refreshSession: refresh,
        leaveSession: leave,
        dismissSession: dismiss,
        markAcceptedByMe,
        sentInvite: invites.sentInvite,
        inviteFriend: invites.inviteFriend,
        cancelSentInvite: invites.cancelSentInvite,
      }}
    >
      {children}
      <IncomingInviteSheet
        invite={joinedPartner ? null : invites.incomingInvite}
        hasActiveWorkout={workoutId !== null}
        busy={invites.busy}
        onAccept={(discard) => void invites.acceptIncoming(discard)}
        onReject={() => void invites.rejectIncoming()}
        onLater={invites.postponeIncoming}
      />
      <IncomingRequestSheet
        request={joinedPartner || invites.incomingInvite ? null : popupRequest}
        busy={busy}
        onAccept={() => void handleAccept()}
        onReject={() => void handleReject()}
        onLater={handleLater}
      />
      <PartnerJoinedSheet username={joinedPartner} onClose={() => setJoinedPartner(null)} />
    </CommunityContext.Provider>
  );
}

export function useCommunity(): CommunityContextValue {
  const ctx = useContext(CommunityContext);
  if (!ctx) {
    throw new Error('useCommunity debe usarse dentro de CommunityProvider');
  }
  return ctx;
}

export function useOptionalCommunity(): CommunityContextValue | null {
  return useContext(CommunityContext);
}
