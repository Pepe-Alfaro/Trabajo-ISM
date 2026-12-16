import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { isApiError } from '@/core/api';
import { haptics } from '@/core/haptics';
import { ConfirmDialog, useToast } from '@/core/components';
import { startWorkout, useCurrentMuscleGroupId, useWorkoutStore } from '@/features/workout/store';

import {
  activateVisibility,
  deactivateVisibility,
  getVisibility,
  listFriendRequests,
} from './api';
import { IncomingInviteSheet } from './components/InviteSheets';
import { PartnerJoinedSheet } from './components/SocialPopups';
import { useSharedSession } from './hooks/useSharedSession';
import { useVisibilityHeartbeat } from './hooks/useVisibilityHeartbeat';
import { useWorkoutInvites } from './hooks/useWorkoutInvites';
import { getCurrentLocationCoords, isLocationError, requestLocationPermission } from './location';
import { listGroupInvites, listGroups } from './groupsApi';
import type { FriendRequests, GroupInvite, GroupListItem, PartnerCandidate, SharedSession, WorkoutInvite } from './types';

const PENDING_POLL_MS = 20_000;
const EMPTY_REQUESTS: FriendRequests = { received: [], sent: [] };

type CommunityContextValue = {
  isVisible: boolean;
  visibilityBusy: boolean;
  toggleVisibility: () => Promise<void>;
  friendRequests: FriendRequests;
  reloadFriendRequests: () => Promise<void>;
  groupInvites: GroupInvite[];
  reloadGroupInvites: () => Promise<void>;
  groups: GroupListItem[] | null;
  groupsError: boolean;
  reloadGroups: () => Promise<void>;
  pendingCount: number;
  session: SharedSession | null;
  refreshSession: () => Promise<SharedSession | null>;
  leaveSession: () => Promise<void>;
  dismissSession: () => void;
  sentInvite: WorkoutInvite | null;
  inviteFriend: (candidate: PartnerCandidate) => Promise<boolean>;
  cancelSentInvite: () => Promise<void>;
  trainTogether: (candidate: PartnerCandidate, routineId: string | null) => Promise<boolean>;
};

const CommunityContext = createContext<CommunityContextValue | null>(null);

export function CommunityProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const { showToast } = useToast();
  const workoutId = useWorkoutStore((state) => state.workoutId);
  const muscleGroupId = useCurrentMuscleGroupId();
  const { session, refresh, leave, dismiss } = useSharedSession();

  const [isVisible, setIsVisible] = useState(false);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [friendRequests, setFriendRequests] = useState<FriendRequests>(EMPTY_REQUESTS);
  const [groupInvites, setGroupInvites] = useState<GroupInvite[]>([]);
  const [groups, setGroups] = useState<GroupListItem[] | null>(null);
  const [groupsError, setGroupsError] = useState(false);
  const [joinedPartner, setJoinedPartner] = useState<string | null>(null);
  const knownSessionRef = useRef<string | null>(null);
  const acceptedByMeRef = useRef<Set<string>>(new Set());

  const invites = useWorkoutInvites({
    onSessionStarted: (sessionId) => {
      if (sessionId) acceptedByMeRef.current.add(sessionId);
      void refresh();
    },
  });

  const syncVisibility = useCallback(async () => {
    try {
      const status = await getVisibility();
      setIsVisible(status.visible);
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    void syncVisibility();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncVisibility();
    });
    return () => subscription.remove();
  }, [syncVisibility]);

  useVisibilityHeartbeat({
    active: isVisible,
    muscleGroupId: workoutId ? muscleGroupId : null,
    onLostVisibility: () => setIsVisible(false),
  });

  const reloadFriendRequests = useCallback(async () => {
    try {
      setFriendRequests(await listFriendRequests());
    } catch {
      return;
    }
  }, []);

  const reloadGroupInvites = useCallback(async () => {
    try {
      setGroupInvites(await listGroupInvites());
    } catch {
      return;
    }
  }, []);

  const reloadGroups = useCallback(async () => {
    try {
      setGroups(await listGroups());
      setGroupsError(false);
    } catch {
      setGroupsError(true);
    }
  }, []);

  useEffect(() => {
    const reload = () => {
      void reloadFriendRequests();
      void reloadGroupInvites();
      void reloadGroups();
    };
    reload();
    const intervalId = setInterval(reload, PENDING_POLL_MS);
    return () => clearInterval(intervalId);
  }, [reloadFriendRequests, reloadGroupInvites, reloadGroups]);

  useEffect(() => {
    if (!session) return;
    if (knownSessionRef.current === session.id) return;
    knownSessionRef.current = session.id;
    if (acceptedByMeRef.current.has(session.id)) return;
    if (session.partner_status === 'training') {
      haptics.success();
      setJoinedPartner(session.partner.username);
    }
  }, [session]);

  const turnOff = useCallback(async () => {
    setVisibilityBusy(true);
    setIsVisible(false);
    try {
      await deactivateVisibility();
      showToast({ message: 'Ya no eres visible', type: 'info' });
    } catch {
      await deactivateVisibility().catch(() => undefined);
    } finally {
      setVisibilityBusy(false);
    }
  }, [showToast]);

  const toggleVisibility = useCallback(async () => {
    if (visibilityBusy) return;
    if (isVisible) {
      await turnOff();
      return;
    }
    const granted = await requestLocationPermission();
    if (!granted) {
      showToast({
        message: 'Necesitamos tu ubicación para mostrarte a la gente de tu gimnasio.',
        type: 'error',
      });
      void Linking.openSettings();
      return;
    }
    setConfirmOpen(true);
  }, [isVisible, showToast, turnOff, visibilityBusy]);

  const confirmActivate = async () => {
    setVisibilityBusy(true);
    try {
      const coords = await getCurrentLocationCoords({ allowCached: true });
      await activateVisibility({
        lat: coords.lat,
        lon: coords.lon,
        muscle_group_id: workoutId ? muscleGroupId : null,
      });
      setIsVisible(true);
      setConfirmOpen(false);
      showToast({ message: 'Ahora eres visible en tu gimnasio', type: 'success' });
    } catch (err) {
      setConfirmOpen(false);
      showToast({
        message:
          isApiError(err) || isLocationError(err)
            ? err.message
            : 'No se pudo activar la visibilidad.',
        type: 'error',
      });
    } finally {
      setVisibilityBusy(false);
    }
  };

  const trainTogether = useCallback(
    async (candidate: PartnerCandidate, routineId: string | null) => {
      if (!useWorkoutStore.getState().workoutId) {
        try {
          await startWorkout(routineId);
        } catch {
          showToast({ message: 'No se pudo iniciar el entrenamiento', type: 'error' });
          return false;
        }
      }
      if (!useWorkoutStore.getState().workoutId) return false;
      return invites.inviteFriend(candidate);
    },
    [invites, showToast],
  );

  return (
    <CommunityContext.Provider
      value={{
        isVisible,
        visibilityBusy,
        toggleVisibility,
        friendRequests,
        reloadFriendRequests,
        groupInvites,
        reloadGroupInvites,
        groups,
        groupsError,
        reloadGroups,
        pendingCount:
          friendRequests.received.length +
          groupInvites.length +
          (groups ?? []).reduce((sum, group) => sum + group.unread_count, 0),
        session,
        refreshSession: refresh,
        leaveSession: leave,
        dismissSession: dismiss,
        sentInvite: invites.sentInvite,
        inviteFriend: invites.inviteFriend,
        cancelSentInvite: invites.cancelSentInvite,
        trainTogether,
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
      <PartnerJoinedSheet username={joinedPartner} onClose={() => setJoinedPartner(null)} />
      <ConfirmDialog
        visible={confirmOpen}
        title="Hacerte visible"
        message="La gente que esté en tu gimnasio verá tu nombre, a qué distancia aproximada estás y si estás entrenando. Nunca verán tu ubicación exacta. Se desactiva sola cuando cierras la app."
        confirmText="Hacerme visible"
        cancelText="Cancelar"
        loading={visibilityBusy}
        onConfirm={() => void confirmActivate()}
        onCancel={() => setConfirmOpen(false)}
      />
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
