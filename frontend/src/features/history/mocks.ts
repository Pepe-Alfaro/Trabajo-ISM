import { MOCK_EXERCISES } from '@/features/exercises/mocks';

import type { HistoryItem, WorkoutDetail } from './types';

function exerciseSummary(id: number) {
  const ex = MOCK_EXERCISES.find((e) => e.id === id) ?? MOCK_EXERCISES[0];
  return {
    id: ex.id,
    name: ex.name,
    muscle_group: ex.muscle_group,
  };
}

export const MOCK_WORKOUT_DETAILS: WorkoutDetail[] = [
  {
    id: 'w-1111',
    routine_name: 'Empuje (Pecho, Hombro, Tríceps)',
    started_at: '2026-12-04T17:30:00Z',
    finished_at: '2026-12-04T18:32:00Z',
    duration_seconds: 3720,
    shared_with: {
      user_id: 'u-aitor',
      username: 'aitor_g',
    },
    exercises: [
      {
        position: 0,
        exercise: exerciseSummary(1),
        sets: [
          { set_number: 1, weight_kg: 80, reps: 8, completed: true },
          { set_number: 2, weight_kg: 82.5, reps: 8, completed: true },
          { set_number: 3, weight_kg: 82.5, reps: 7, completed: true },
        ],
      },
      {
        position: 1,
        exercise: exerciseSummary(9),
        sets: [
          { set_number: 1, weight_kg: 50, reps: 10, completed: true },
          { set_number: 2, weight_kg: 50, reps: 9, completed: true },
        ],
      },
    ],
  },
  {
    id: 'w-2222',
    routine_name: null,
    started_at: '2026-12-01T11:00:00Z',
    finished_at: '2026-12-01T11:48:00Z',
    duration_seconds: 2880,
    shared_with: {
      user_id: null,
      username: 'Usuario eliminado',
    },
    exercises: [
      {
        position: 0,
        exercise: exerciseSummary(5),
        sets: [
          { set_number: 1, weight_kg: 0, reps: 10, completed: true },
          { set_number: 2, weight_kg: 0, reps: 9, completed: true },
          { set_number: 3, weight_kg: 0, reps: 8, completed: true },
        ],
      },
      {
        position: 1,
        exercise: exerciseSummary(12),
        sets: [
          { set_number: 1, weight_kg: 30, reps: 12, completed: true },
          { set_number: 2, weight_kg: 30, reps: 10, completed: true },
        ],
      },
    ],
  },
  {
    id: 'w-3333',
    routine_name: 'Pierna A',
    started_at: '2026-11-28T16:15:00Z',
    finished_at: '2026-11-28T17:25:00Z',
    duration_seconds: 4200,
    shared_with: null,
    exercises: [
      {
        position: 0,
        exercise: exerciseSummary(17),
        sets: [
          { set_number: 1, weight_kg: 100, reps: 8, completed: true },
          { set_number: 2, weight_kg: 105, reps: 8, completed: true },
          { set_number: 3, weight_kg: 105, reps: 8, completed: true },
        ],
      },
      {
        position: 1,
        exercise: exerciseSummary(21),
        sets: [
          { set_number: 1, weight_kg: 90, reps: 10, completed: true },
          { set_number: 2, weight_kg: 90, reps: 10, completed: true },
        ],
      },
    ],
  },
];

export const MOCK_HISTORY_ITEMS: HistoryItem[] = MOCK_WORKOUT_DETAILS.map((detail) => {
  let completedSets = 0;
  let totalVolume = 0;
  for (const ex of detail.exercises) {
    for (const set of ex.sets) {
      if (set.completed) {
        completedSets += 1;
        totalVolume += set.weight_kg * set.reps;
      }
    }
  }
  return {
    id: detail.id,
    routine_name: detail.routine_name,
    started_at: detail.started_at,
    duration_seconds: detail.duration_seconds,
    exercise_count: detail.exercises.length,
    completed_sets: completedSets,
    total_volume_kg: totalVolume,
    is_shared: detail.shared_with !== null,
  };
});

