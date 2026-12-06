import { getRoutine } from '@/features/routines';

import type {
  ActiveWorkoutRemote,
  FinishWorkoutPayload,
  FinishWorkoutResponse,
  PreviousSet,
  PreviousSetsMap,
  WorkoutStartExercise,
  WorkoutStartResponse,
} from './types';

export const MOCK_PREVIOUS_SETS: Record<number, PreviousSet[]> = {
  1: [
    { set_number: 1, weight_kg: 80, reps: 8 },
    { set_number: 2, weight_kg: 80, reps: 8 },
    { set_number: 3, weight_kg: 80, reps: 7 },
    { set_number: 4, weight_kg: 75, reps: 8 },
  ],
  2: [
    { set_number: 1, weight_kg: 26, reps: 10 },
    { set_number: 2, weight_kg: 26, reps: 10 },
    { set_number: 3, weight_kg: 24, reps: 10 },
  ],
  9: [
    { set_number: 1, weight_kg: 45, reps: 10 },
    { set_number: 2, weight_kg: 45, reps: 9 },
    { set_number: 3, weight_kg: 42.5, reps: 10 },
  ],
  10: [
    { set_number: 1, weight_kg: 12, reps: 12 },
    { set_number: 2, weight_kg: 12, reps: 12 },
    { set_number: 3, weight_kg: 10, reps: 12 },
  ],
  15: [
    { set_number: 1, weight_kg: 25, reps: 12 },
    { set_number: 2, weight_kg: 25, reps: 12 },
    { set_number: 3, weight_kg: 22.5, reps: 12 },
  ],
  19: [
    { set_number: 1, weight_kg: 100, reps: 8 },
    { set_number: 2, weight_kg: 100, reps: 8 },
    { set_number: 3, weight_kg: 95, reps: 8 },
  ],
};

let mockActiveWorkout: ActiveWorkoutRemote | null = null;
const mockFinishedResponses = new Map<string, FinishWorkoutResponse>();

export function buildMockPreviousMap(exerciseIds: number[]): PreviousSetsMap {
  const result: PreviousSetsMap = {};
  for (const id of exerciseIds) {
    result[String(id)] = MOCK_PREVIOUS_SETS[id] ? [...MOCK_PREVIOUS_SETS[id]] : [];
  }
  return result;
}

export async function mockStartWorkout(
  routineId: string | null,
): Promise<WorkoutStartResponse> {
  if (mockActiveWorkout) {
    throw {
      status: 409,
      code: 'ACTIVE_WORKOUT_EXISTS',
      message: 'Ya existe un entrenamiento activo',
      active_workout_id: mockActiveWorkout.id,
    };
  }

  let routineName: string | null = null;
  let exercises: WorkoutStartExercise[] = [];

  if (routineId !== null) {
    const routine = await getRoutine(routineId);
    routineName = routine.name;
    exercises = routine.exercises.map((item) => ({
      exercise: item.exercise,
      position: item.position,
      target_sets: item.sets,
      target_reps: item.reps,
      rest_seconds: item.rest_seconds,
      previous: MOCK_PREVIOUS_SETS[item.exercise.id]
        ? [...MOCK_PREVIOUS_SETS[item.exercise.id]]
        : [],
    }));
  }

  const startedAt = new Date().toISOString();
  const id = `workout-mock-${Date.now()}`;

  mockActiveWorkout = {
    id,
    routine_id: routineId,
    routine_name: routineName,
    started_at: startedAt,
  };

  return {
    id,
    routine_id: routineId,
    routine_name: routineName,
    started_at: startedAt,
    exercises,
  };
}

export function mockGetActiveWorkout(): ActiveWorkoutRemote | null {
  return mockActiveWorkout ? { ...mockActiveWorkout } : null;
}

export function mockFinishWorkout(
  workoutId: string,
  payload: FinishWorkoutPayload,
): FinishWorkoutResponse {
  const cached = mockFinishedResponses.get(workoutId);
  if (cached) {
    return { ...cached };
  }

  const completedExercises = payload.exercises
    .map((ex) => ({
      ...ex,
      sets: ex.sets.filter((s) => s.completed),
    }))
    .filter((ex) => ex.sets.length > 0);

  let completedSets = 0;
  let totalVolumeKg = 0;

  for (const ex of completedExercises) {
    for (const set of ex.sets) {
      completedSets += 1;
      totalVolumeKg += set.weight_kg * set.reps;
    }
  }

  if (completedSets === 0) {
    throw {
      status: 422,
      code: 'WORKOUT_EMPTY',
      message: 'No hay series completadas en el entrenamiento',
    };
  }

  const startedMs = mockActiveWorkout
    ? new Date(mockActiveWorkout.started_at).getTime()
    : new Date(payload.finished_at).getTime();
  const finishedMs = new Date(payload.finished_at).getTime();
  const durationSeconds = Math.max(0, Math.round((finishedMs - startedMs) / 1000));

  const response: FinishWorkoutResponse = {
    id: workoutId,
    duration_seconds: durationSeconds,
    exercise_count: completedExercises.length,
    completed_sets: completedSets,
    total_volume_kg: Math.round(totalVolumeKg * 100) / 100,
    is_shared: false,
  };

  mockFinishedResponses.set(workoutId, response);
  if (mockActiveWorkout?.id === workoutId) {
    mockActiveWorkout = null;
  }

  return response;
}

export function mockDiscardWorkout(workoutId: string): void {
  if (mockFinishedResponses.has(workoutId)) {
    throw {
      status: 409,
      code: 'WORKOUT_FINISHED',
      message: 'El entrenamiento ya está finalizado',
    };
  }
  if (mockActiveWorkout?.id === workoutId) {
    mockActiveWorkout = null;
  }
}
