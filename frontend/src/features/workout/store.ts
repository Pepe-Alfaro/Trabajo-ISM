import AsyncStorage from '@react-native-async-storage/async-storage';
import { haptics } from '@/core/haptics';
import type { ExerciseSummary } from '@/features/exercises';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';

import {
  discardWorkoutRequest,
  extractActiveWorkoutId,
  finishWorkoutRequest,
  getActiveWorkoutRequest,
  getPreviousSetsRequest,
  hasApiErrorCode,
  isActiveWorkoutConflict,
  startWorkoutRequest,
} from './api';
import { cancelAllRestNotifications } from './restNotifications';
import type {
  ActiveWorkoutState,
  ExerciseEntry,
  FinishWorkoutPayload,
  FinishWorkoutResponse,
  SetEntry,
  SharedPartner,
  WorkoutStartResponse,
} from './types';
import { createLocalId, isLikelyNetworkError, isStaleWorkout } from './utils';

const STORAGE_KEY = 'gymtracker-active-workout';
const DEFAULT_REST_SECONDS = 90;

export type ConflictPrompt = {
  pendingRoutineId: string | null;
  activeWorkoutId: string | null;
};

export type FinishWorkoutResult =
  | { ok: true; summary: FinishWorkoutResponse }
  | { ok: false; reason: 'empty' | 'offline' | 'error'; message: string };

type WorkoutNavigator = () => void;
let openActiveWorkoutHandler: WorkoutNavigator | null = null;

export function registerWorkoutNavigator(handler: WorkoutNavigator | null): void {
  openActiveWorkoutHandler = handler;
}

export function openActiveWorkoutModal(): void {
  openActiveWorkoutHandler?.();
}

type WorkoutStore = ActiveWorkoutState & {
  lastCompletedExerciseLocalId: string | null;
  conflictPrompt: ConflictPrompt | null;
  remoteActiveConflictId: string | null;
  startWorkout: (routineId: string | null) => Promise<void>;
  loadSharedWorkout: (response: WorkoutStartResponse, partner: SharedPartner) => void;
  resolveConflictContinue: () => void;
  resolveConflictDiscardAndStart: () => Promise<void>;
  dismissConflictPrompt: () => void;
  addExercises: (exercises: ExerciseSummary[]) => Promise<void>;
  removeExercise: (exLocalId: string) => void;
  addSet: (exLocalId: string) => void;
  addDropSet: (exLocalId: string, afterSetLocalId: string) => void;
  setDropSet: (exLocalId: string, setLocalId: string, isDrop: boolean) => void;
  removeSet: (exLocalId: string, setLocalId: string) => void;
  updateSet: (
    exLocalId: string,
    setLocalId: string,
    patch: { weightKg?: number | null; reps?: number | null },
  ) => void;
  toggleSetCompleted: (exLocalId: string, setLocalId: string) => CompleteResult;
  setRestNotificationId: (notificationId: string | null) => void;
  adjustRest: (deltaSeconds: number) => void;
  skipRest: () => void;
  finishWorkout: () => Promise<FinishWorkoutResult>;
  retryPendingFinish: () => Promise<FinishWorkoutResponse | null>;
  discardWorkout: () => Promise<void>;
  setSharedPartner: (partner: SharedPartner | null) => void;
  dropStaleWorkout: () => Promise<boolean>;
  recoverOnAppStart: () => Promise<boolean>;
  discardRemoteActiveWorkout: () => Promise<void>;
  dismissRemoteActiveConflict: () => void;
};

const EMPTY_ACTIVE_STATE: ActiveWorkoutState & {
  lastCompletedExerciseLocalId: string | null;
} = {
  workoutId: null,
  routineId: null,
  routineName: null,
  startedAt: null,
  exercises: [],
  rest: null,
  sharedPartner: null,
  pendingFinish: null,
  lastCompletedExerciseLocalId: null,
};

function mapStartResponseToExercises(response: WorkoutStartResponse): ExerciseEntry[] {
  return response.exercises.map((item) => {
    const previous = item.previous.map((p) => ({
      setNumber: p.set_number,
      weightKg: p.weight_kg,
      reps: p.reps,
    }));

    const setCount = Math.max(1, item.target_sets);
    const sets: SetEntry[] = Array.from({ length: setCount }, (_, index) => {
      const prev = previous[index];
      const defaultWeight = item.exercise.is_bodyweight ? 0 : null;
      return {
        localId: createLocalId('set'),
        setNumber: index + 1,
        weightKg: prev ? prev.weightKg : defaultWeight,
        reps: prev ? prev.reps : item.target_reps,
        completed: false,
      };
    });

    return {
      localId: createLocalId('ex'),
      exercise: item.exercise,
      restSeconds: item.rest_seconds,
      targetReps: item.target_reps,
      previous,
      sets,
    };
  });
}

function renumberSets(sets: SetEntry[]): SetEntry[] {
  return sets.map((set, index) => ({
    ...set,
    setNumber: index + 1,
  }));
}

function buildFinishPayload(exercises: ExerciseEntry[]): FinishWorkoutPayload {
  return {
    finished_at: new Date().toISOString(),
    exercises: exercises.map((ex, exIndex) => ({
      exercise_id: ex.exercise.id,
      position: exIndex,
      rest_seconds: ex.restSeconds,
      sets: ex.sets.map((set, setIndex) => ({
        set_number: setIndex + 1,
        weight_kg: set.weightKg !== null && set.weightKg >= 0 ? set.weightKg : 0,
        reps: set.reps !== null && set.reps > 0 ? set.reps : 1,
        completed: set.completed,
        is_drop: set.isDrop ?? false,
      })),
    })),
  };
}

function hasAnyCompletedSet(exercises: ExerciseEntry[]): boolean {
  return exercises.some((ex) => ex.sets.some((set) => set.completed));
}

function clearActiveSessionPreservePending(state: WorkoutStore): Partial<WorkoutStore> {
  return {
    ...EMPTY_ACTIVE_STATE,
    pendingFinish: state.pendingFinish,
    conflictPrompt: null,
  };
}

export type CompleteResult = 'ok' | 'missing' | 'order';

export function completeErrorMessage(result: CompleteResult): string | null {
  if (result === 'order') return 'Marca antes la serie anterior';
  if (result === 'missing') return 'Introduce el peso y las repeticiones';
  return null;
}

export const useWorkoutStore = create<WorkoutStore>()(
  persist(
    (set, get) => ({
      ...EMPTY_ACTIVE_STATE,
      conflictPrompt: null,
      remoteActiveConflictId: null,

      startWorkout: async (routineId) => {
        try {
          const response = await startWorkoutRequest(routineId);
          set((state) => ({
            workoutId: response.id,
            routineId: response.routine_id,
            routineName: response.routine_name,
            startedAt: response.started_at,
            exercises: mapStartResponseToExercises(response),
            rest: null,
            sharedPartner: null,
            lastCompletedExerciseLocalId: null,
            conflictPrompt: null,
            remoteActiveConflictId: null,
            pendingFinish: state.pendingFinish,
          }));
          openActiveWorkoutModal();
        } catch (error) {
          if (isActiveWorkoutConflict(error)) {
            let activeId = extractActiveWorkoutId(error) ?? get().workoutId;
            if (!activeId) {
              try {
                const remoteActive = await getActiveWorkoutRequest();
                activeId = remoteActive?.id ?? null;
              } catch {
                activeId = null;
              }
            }
            set({
              conflictPrompt: {
                pendingRoutineId: routineId,
                activeWorkoutId: activeId,
              },
            });
            return;
          }
          throw error;
        }
      },

      loadSharedWorkout: (response, partner) => {
        void cancelAllRestNotifications();
        set((state) => ({
          workoutId: response.id,
          routineId: response.routine_id,
          routineName: response.routine_name,
          startedAt: response.started_at,
          exercises: mapStartResponseToExercises(response),
          rest: null,
          sharedPartner: partner,
          lastCompletedExerciseLocalId: null,
          conflictPrompt: null,
          remoteActiveConflictId: null,
          pendingFinish: state.pendingFinish,
        }));
        openActiveWorkoutModal();
      },

      resolveConflictContinue: () => {
        const { workoutId, conflictPrompt } = get();
        set({ conflictPrompt: null });
        if (workoutId) {
          openActiveWorkoutModal();
          return;
        }
        if (conflictPrompt?.activeWorkoutId) {
          set({ remoteActiveConflictId: conflictPrompt.activeWorkoutId });
        }
      },

      resolveConflictDiscardAndStart: async () => {
        const prompt = get().conflictPrompt;
        if (!prompt) return;
        let idToDiscard = prompt.activeWorkoutId ?? get().workoutId;
        if (!idToDiscard) {
          try {
            const remoteActive = await getActiveWorkoutRequest();
            idToDiscard = remoteActive?.id ?? null;
          } catch {
            idToDiscard = null;
          }
        }
        if (idToDiscard) {
          try {
            await discardWorkoutRequest(idToDiscard);
          } catch {
            // If network fails, clear local state and let the next start attempt proceed
          }
        }
        set((state) => ({
          ...clearActiveSessionPreservePending(state),
        }));
        await get().startWorkout(prompt.pendingRoutineId);
      },

      dismissConflictPrompt: () => {
        set({ conflictPrompt: null });
      },

      addExercises: async (exercisesToAdd) => {
        if (exercisesToAdd.length === 0) return;

        const newEntries: ExerciseEntry[] = exercisesToAdd.map((exercise) => ({
          localId: createLocalId('ex'),
          exercise,
          restSeconds: DEFAULT_REST_SECONDS,
          previous: [],
          sets: [
            {
              localId: createLocalId('set'),
              setNumber: 1,
              weightKg: exercise.is_bodyweight ? 0 : null,
              reps: null,
              completed: false,
            },
          ],
        }));

        const addedLocalIds = new Set(newEntries.map((entry) => entry.localId));
        set((state) => ({
          exercises: [...state.exercises, ...newEntries],
        }));

        try {
          const previousMap = await getPreviousSetsRequest(
            exercisesToAdd.map((item) => item.id),
          );
          set((state) => ({
            exercises: state.exercises.map((entry) => {
              if (!addedLocalIds.has(entry.localId)) return entry;
              const rawPrevious = previousMap[String(entry.exercise.id)] ?? [];
              const previous = rawPrevious.map((p) => ({
                setNumber: p.set_number,
                weightKg: p.weight_kg,
                reps: p.reps,
              }));
              const firstPrev = previous[0];
              const sets = entry.sets.map((s, idx) => {
                if (idx === 0 && firstPrev && !s.completed && s.reps === null) {
                  return {
                    ...s,
                    weightKg: s.weightKg ?? firstPrev.weightKg,
                    reps: firstPrev.reps,
                  };
                }
                return s;
              });
              return { ...entry, previous, sets };
            }),
          }));
        } catch {
          // Offline or API error: previous stays empty without blocking workout
        }
      },

      removeExercise: (exLocalId) => {
        set((state) => {
          const exercises = state.exercises.filter((ex) => ex.localId !== exLocalId);
          const rest =
            state.rest?.exerciseLocalId === exLocalId ? null : state.rest;
          const lastCompletedExerciseLocalId =
            state.lastCompletedExerciseLocalId === exLocalId
              ? null
              : state.lastCompletedExerciseLocalId;
          return { exercises, rest, lastCompletedExerciseLocalId };
        });
      },

      addSet: (exLocalId) => {
        set((state) => ({
          exercises: state.exercises.map((ex) => {
            if (ex.localId !== exLocalId) return ex;
            const nextIndex = ex.sets.length;
            const lastSet = [...ex.sets].reverse().find((s) => !s.isDrop);
            const prevForIndex = ex.previous[ex.sets.filter((s) => !s.isDrop).length];
            const defaultWeight = ex.exercise.is_bodyweight ? 0 : null;
            const nextSet: SetEntry = {
              localId: createLocalId('set'),
              setNumber: nextIndex + 1,
              weightKg: lastSet?.weightKg ?? prevForIndex?.weightKg ?? defaultWeight,
              reps: lastSet?.reps ?? prevForIndex?.reps ?? null,
              completed: false,
            };
            return { ...ex, sets: [...ex.sets, nextSet] };
          }),
        }));
      },

      addDropSet: (exLocalId, afterSetLocalId) => {
        set((state) => ({
          exercises: state.exercises.map((ex) => {
            if (ex.localId !== exLocalId) return ex;
            const parentIndex = ex.sets.findIndex((s) => s.localId === afterSetLocalId);
            if (parentIndex === -1) return ex;
            let insertAt = parentIndex + 1;
            while (ex.sets[insertAt]?.isDrop) insertAt += 1;
            const source = ex.sets[insertAt - 1];
            const dropSet: SetEntry = {
              localId: createLocalId('set'),
              setNumber: insertAt + 1,
              weightKg: source.weightKg,
              reps: null,
              completed: false,
              isDrop: true,
            };
            const sets = [...ex.sets.slice(0, insertAt), dropSet, ...ex.sets.slice(insertAt)];
            return { ...ex, sets: renumberSets(sets) };
          }),
        }));
      },

      setDropSet: (exLocalId, setLocalId, isDrop) => {
        set((state) => ({
          exercises: state.exercises.map((ex) => {
            if (ex.localId !== exLocalId) return ex;
            const index = ex.sets.findIndex((s) => s.localId === setLocalId);
            if (index <= 0 && isDrop) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) => (s.localId === setLocalId ? { ...s, isDrop } : s)),
            };
          }),
        }));
      },

      removeSet: (exLocalId, setLocalId) => {
        set((state) => {
          const exercises = state.exercises.map((ex) => {
            if (ex.localId !== exLocalId) return ex;
            return {
              ...ex,
              sets: renumberSets(ex.sets.filter((s) => s.localId !== setLocalId)),
            };
          });
          const rest = state.rest?.setLocalId === setLocalId ? null : state.rest;
          return { exercises, rest };
        });
      },

      updateSet: (exLocalId, setLocalId, patch) => {
        set((state) => ({
          exercises: state.exercises.map((ex) => {
            if (ex.localId !== exLocalId) return ex;
            const index = ex.sets.findIndex((s) => s.localId === setLocalId);
            if (index === -1) return ex;
            const target = ex.sets[index];
            const weightChanged = patch.weightKg !== undefined && patch.weightKg !== target.weightKg;
            const repsChanged = patch.reps !== undefined && patch.reps !== target.reps;
            if (!weightChanged && !repsChanged) return ex;
            const nextWeight = weightChanged ? patch.weightKg : null;
            const nextReps = repsChanged ? patch.reps : null;
            return {
              ...ex,
              sets: ex.sets.map((s, i) => {
                if (i === index) {
                  return {
                    ...s,
                    ...patch,
                    weightEdited: s.weightEdited || weightChanged,
                    repsEdited: s.repsEdited || repsChanged,
                  };
                }
                if (i < index || s.completed || s.isDrop || target.isDrop) return s;
                return {
                  ...s,
                  weightKg: nextWeight != null && !s.weightEdited ? nextWeight : s.weightKg,
                  reps: nextReps != null && !s.repsEdited ? nextReps : s.reps,
                };
              }),
            };
          }),
        }));
      },

      toggleSetCompleted: (exLocalId, setLocalId) => {
        const state = get();
        const exercise = state.exercises.find((ex) => ex.localId === exLocalId);
        const targetIndex = exercise?.sets.findIndex((s) => s.localId === setLocalId) ?? -1;
        const targetSet = exercise?.sets[targetIndex];
        if (!exercise || !targetSet) return 'missing';

        if (!targetSet.completed) {
          if (exercise.sets.slice(0, targetIndex).some((s) => !s.completed)) {
            return 'order';
          }
          const validReps = targetSet.reps !== null && targetSet.reps > 0;
          const validWeight = targetSet.weightKg !== null && targetSet.weightKg >= 0;
          if (!validReps || !validWeight) {
            return 'missing';
          }

          const restSeconds = exercise.restSeconds;
          const dropFollows = exercise.sets[targetIndex + 1]?.isDrop ?? false;
          const nextRest = dropFollows
            ? null
            : restSeconds > 0
              ? {
                  exerciseLocalId: exLocalId,
                  setLocalId,
                  endsAt: Date.now() + restSeconds * 1000,
                  totalSeconds: restSeconds,
                  notificationId: null,
                }
              : state.rest;

          set((prev) => ({
            exercises: prev.exercises.map((ex) =>
              ex.localId !== exLocalId
                ? ex
                : {
                    ...ex,
                    sets: ex.sets.map((s) =>
                      s.localId === setLocalId ? { ...s, completed: true } : s,
                    ),
                  },
            ),
            rest: nextRest,
            lastCompletedExerciseLocalId: exLocalId,
          }));
          haptics.tap();
          return 'ok';
        }

        set((prev) => ({
          exercises: prev.exercises.map((ex) =>
            ex.localId !== exLocalId
              ? ex
              : {
                  ...ex,
                  sets: ex.sets.map((s) =>
                    s.localId === setLocalId ? { ...s, completed: false } : s,
                  ),
                },
          ),
          rest: prev.rest?.setLocalId === setLocalId ? null : prev.rest,
        }));
        return 'ok';
      },

      setRestNotificationId: (notificationId) => {
        set((state) => {
          if (!state.rest) return state;
          return {
            rest: { ...state.rest, notificationId },
          };
        });
      },

      adjustRest: (deltaSeconds) => {
        set((state) => {
          if (!state.rest) return state;
          const nextEndsAt = state.rest.endsAt + deltaSeconds * 1000;
          const remainingSeconds = Math.ceil((nextEndsAt - Date.now()) / 1000);
          if (remainingSeconds <= 0) {
            return { rest: null };
          }
          return {
            rest: {
              ...state.rest,
              endsAt: nextEndsAt,
              totalSeconds: Math.max(state.rest.totalSeconds, remainingSeconds),
            },
          };
        });
      },

      skipRest: () => {
        set({ rest: null });
      },

      finishWorkout: async () => {
        const state = get();
        if (!state.workoutId) {
          return { ok: false, reason: 'error', message: 'No hay ningún entrenamiento activo' };
        }
        if (!hasAnyCompletedSet(state.exercises)) {
          return { ok: false, reason: 'empty', message: 'No has registrado ninguna serie' };
        }

        const workoutId = state.workoutId;
        const payload = buildFinishPayload(state.exercises);

        try {
          const summary = await finishWorkoutRequest(workoutId, payload);
          set((current) => ({
            ...clearActiveSessionPreservePending(current),
          }));
          return { ok: true, summary };
        } catch (error) {
          if (hasApiErrorCode(error, 422, 'WORKOUT_EMPTY')) {
            return { ok: false, reason: 'empty', message: 'No has registrado ninguna serie' };
          }
          if (isLikelyNetworkError(error)) {
            set({
              ...EMPTY_ACTIVE_STATE,
              pendingFinish: { workoutId, payload },
              conflictPrompt: null,
            });
            return {
              ok: false,
              reason: 'offline',
              message:
                'Sin conexión. El entrenamiento se enviará automáticamente al recuperar internet.',
            };
          }
          return {
            ok: false,
            reason: 'error',
            message: 'No se pudo finalizar el entrenamiento. Inténtalo de nuevo.',
          };
        }
      },

      retryPendingFinish: async () => {
        const pending = get().pendingFinish;
        if (!pending) return null;

        try {
          const summary = await finishWorkoutRequest(pending.workoutId, pending.payload);
          set({ pendingFinish: null });
          return summary;
        } catch (error) {
          if (
            hasApiErrorCode(error, 404, 'WORKOUT_NOT_FOUND') ||
            hasApiErrorCode(error, 422, 'WORKOUT_EMPTY')
          ) {
            set({ pendingFinish: null });
          }
          return null;
        }
      },

      discardWorkout: async () => {
        const workoutId = get().workoutId;
        try {
          if (workoutId) {
            await discardWorkoutRequest(workoutId);
          }
        } catch {
          // Offline or already gone: local state is always cleared on discard
        } finally {
          set((state) => ({
            ...clearActiveSessionPreservePending(state),
          }));
        }
      },

      setSharedPartner: (partner) => {
        set({ sharedPartner: partner });
      },

      dropStaleWorkout: async () => {
        const { workoutId, startedAt } = get();
        if (!workoutId || !isStaleWorkout(startedAt)) return false;
        await cancelAllRestNotifications();
        await get().discardWorkout();
        return true;
      },

      recoverOnAppStart: async () => {
        if (get().pendingFinish) {
          await get().retryPendingFinish();
        }
        let dropped = await get().dropStaleWorkout();
        const localId = get().workoutId;
        try {
          const remote = await getActiveWorkoutRequest();
          if (get().workoutId !== localId || (remote?.id ?? null) === localId) return dropped;
          if (localId) {
            await cancelAllRestNotifications();
            set((state) => clearActiveSessionPreservePending(state));
            dropped = true;
          }
          if (remote) {
            set({ remoteActiveConflictId: remote.id });
          }
        } catch {
          return dropped;
        }
        return dropped;
      },

      discardRemoteActiveWorkout: async () => {
        const remoteId = get().remoteActiveConflictId;
        if (!remoteId) return;
        await discardWorkoutRequest(remoteId);
        set({ remoteActiveConflictId: null });
      },

      dismissRemoteActiveConflict: () => {
        set({ remoteActiveConflictId: null });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        workoutId: state.workoutId,
        routineId: state.routineId,
        routineName: state.routineName,
        startedAt: state.startedAt,
        exercises: state.exercises,
        rest: state.rest,
        sharedPartner: state.sharedPartner,
        pendingFinish: state.pendingFinish,
        lastCompletedExerciseLocalId: state.lastCompletedExerciseLocalId,
      }),
    },
  ),
);

export async function startWorkout(routineId: string | null): Promise<void> {
  await useWorkoutStore.getState().startWorkout(routineId);
}

export function loadSharedWorkout(response: WorkoutStartResponse, partner: SharedPartner): void {
  useWorkoutStore.getState().loadSharedWorkout(response, partner);
}

export function setSharedPartner(partner: SharedPartner | null): void {
  useWorkoutStore.getState().setSharedPartner(partner);
}

export function useActiveWorkout(): {
  hasActive: boolean;
  workoutId: string | null;
  startedAt: string | null;
} {
  return useWorkoutStore(
    useShallow((state) => ({
      hasActive: state.workoutId !== null,
      workoutId: state.workoutId,
      startedAt: state.startedAt,
    })),
  );
}

export function useCurrentMuscleGroupId(): number | null {
  return useWorkoutStore((state) => {
    if (state.exercises.length === 0) return null;

    if (state.lastCompletedExerciseLocalId) {
      const recent = state.exercises.find(
        (ex) =>
          ex.localId === state.lastCompletedExerciseLocalId &&
          ex.sets.some((s) => s.completed),
      );
      if (recent) {
        return recent.exercise.muscle_group.id;
      }
    }

    const anyCompleted = state.exercises.find((ex) =>
      ex.sets.some((s) => s.completed),
    );
    if (anyCompleted) {
      return anyCompleted.exercise.muscle_group.id;
    }

    return state.exercises[0].exercise.muscle_group.id;
  });
}
