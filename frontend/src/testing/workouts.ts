import type { WorkoutStartExercise, WorkoutStartResponse } from '@/features/workout/types';

export function startExercise(overrides: Partial<WorkoutStartExercise> = {}): WorkoutStartExercise {
  return {
    exercise: {
      id: 1,
      name: 'Press banca',
      muscle_group: { id: 1, name: 'Pecho' },
      is_bodyweight: false,
      equipment: 'barra',
    },
    position: 0,
    target_sets: 3,
    target_reps: 10,
    rest_seconds: 90,
    previous: [],
    ...overrides,
  };
}

export function startResponse(overrides: Partial<WorkoutStartResponse> = {}): WorkoutStartResponse {
  return {
    id: 'w1',
    routine_id: 'r1',
    routine_name: 'Empuje',
    started_at: new Date().toISOString(),
    exercises: [startExercise()],
    ...overrides,
  };
}
