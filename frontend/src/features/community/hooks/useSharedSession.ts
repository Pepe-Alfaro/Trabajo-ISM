import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { setSharedPartner, useWorkoutStore } from '@/features/workout/store';

import { getSharedSession, leaveSharedSession, updateLiveProgress } from '../api';
import type { LiveProgressPayload, SharedSession } from '../types';

const SESSION_POLL_MS = 8_000;
const PROGRESS_HEARTBEAT_MS = 20_000;
const PROGRESS_DEBOUNCE_MS = 1_500;

export type UseSharedSessionResult = {
  session: SharedSession | null;
  refresh: () => Promise<SharedSession | null>;
  leave: () => Promise<void>;
  dismiss: () => void;
};

function buildProgress(): LiveProgressPayload | null {
  const state = useWorkoutStore.getState();
  if (!state.workoutId) return null;
  let completed = 0;
  let total = 0;
  let current: string | null = null;
  for (const entry of state.exercises) {
    for (const set of entry.sets) {
      total += 1;
      if (set.completed) completed += 1;
      else if (current === null) current = entry.exercise.name;
    }
  }
  const restingUntil =
    state.rest && state.rest.endsAt > Date.now() ? new Date(state.rest.endsAt).toISOString() : null;
  const exercises = state.exercises.slice(0, 40).map((entry) => ({
    name: entry.exercise.name,
    sets: entry.sets.slice(0, 50).map((set) => ({
      weight_kg: set.weightKg,
      reps: set.reps,
      completed: set.completed,
    })),
  }));
  return {
    exercises,
    current_exercise: current,
    completed_sets: completed,
    total_sets: total,
    resting_until: restingUntil,
  };
}

export function useSharedSession(): UseSharedSessionResult {
  const workoutId = useWorkoutStore((state) => state.workoutId);
  const [session, setSession] = useState<SharedSession | null>(null);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const lastSentRef = useRef<string>('');

  const refresh = useCallback(async () => {
    if (!useWorkoutStore.getState().workoutId) {
      setSession(null);
      return null;
    }
    try {
      const next = await getSharedSession();
      setSession(next);
      const partner = useWorkoutStore.getState().sharedPartner;
      if (next && next.partner_status !== 'left') {
        if (partner?.userId !== next.partner.user_id) {
          setSharedPartner({ userId: next.partner.user_id, username: next.partner.username });
        }
      }
      return next;
    } catch {
      return null;
    }
  }, []);

  const pushProgress = useCallback(async (force: boolean) => {
    const payload = buildProgress();
    if (!payload) return;
    const key = JSON.stringify(payload);
    if (!force && key === lastSentRef.current) return;
    try {
      await updateLiveProgress(payload);
      lastSentRef.current = key;
    } catch {
      return;
    }
  }, []);

  useEffect(() => {
    if (!workoutId) {
      setSession(null);
      setDismissedId(null);
      lastSentRef.current = '';
      return;
    }
    void refresh();
    const intervalId = setInterval(() => void refresh(), SESSION_POLL_MS);
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') void refresh();
    });
    return () => {
      clearInterval(intervalId);
      sub.remove();
    };
  }, [workoutId, refresh]);

  const sharing = session !== null && session.partner_status === 'training';

  useEffect(() => {
    if (!sharing) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    void pushProgress(true);
    const unsubscribe = useWorkoutStore.subscribe(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void pushProgress(false), PROGRESS_DEBOUNCE_MS);
    });
    const heartbeat = setInterval(() => void pushProgress(true), PROGRESS_HEARTBEAT_MS);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(heartbeat);
      unsubscribe();
    };
  }, [sharing, pushProgress]);

  const leave = useCallback(async () => {
    await leaveSharedSession();
    setSharedPartner(null);
    setSession(null);
  }, []);

  const dismiss = useCallback(() => {
    if (session) setDismissedId(session.id);
    setSharedPartner(null);
  }, [session]);

  const visibleSession = session && session.id !== dismissedId ? session : null;

  return { session: visibleSession, refresh, leave, dismiss };
}
