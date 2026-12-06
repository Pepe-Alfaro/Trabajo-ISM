import { MOCK_EXERCISES } from '@/features/exercises/mocks';

import type { RoutineDetail } from './types';

function pickExercise(id: number) {
  const ex = MOCK_EXERCISES.find((item) => item.id === id) ?? MOCK_EXERCISES[0];
  return {
    id: ex.id,
    name: ex.name,
    muscle_group: ex.muscle_group,
    is_bodyweight: ex.is_bodyweight,
  };
}

export const INITIAL_MOCK_ROUTINES: RoutineDetail[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Empuje (Pecho, Hombro, Tríceps)',
    created_at: '2026-11-15T10:00:00Z',
    updated_at: '2026-12-01T18:30:00Z',
    exercises: [
      {
        id: 're-1',
        position: 0,
        sets: 4,
        reps: 8,
        rest_seconds: 120,
        exercise: pickExercise(1),
      },
      {
        id: 're-2',
        position: 1,
        sets: 3,
        reps: 10,
        rest_seconds: 90,
        exercise: pickExercise(2),
      },
      {
        id: 're-3',
        position: 2,
        sets: 3,
        reps: 10,
        rest_seconds: 90,
        exercise: pickExercise(9),
      },
      {
        id: 're-4',
        position: 3,
        sets: 3,
        reps: 12,
        rest_seconds: 60,
        exercise: pickExercise(10),
      },
      {
        id: 're-5',
        position: 4,
        sets: 3,
        reps: 12,
        rest_seconds: 60,
        exercise: pickExercise(15),
      },
    ],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Pierna A',
    created_at: '2026-11-18T11:00:00Z',
    updated_at: '2026-11-29T17:15:00Z',
    exercises: [
      {
        id: 're-6',
        position: 0,
        sets: 4,
        reps: 8,
        rest_seconds: 150,
        exercise: pickExercise(17),
      },
      {
        id: 're-7',
        position: 1,
        sets: 3,
        reps: 10,
        rest_seconds: 120,
        exercise: pickExercise(21),
      },
      {
        id: 're-8',
        position: 2,
        sets: 3,
        reps: 12,
        rest_seconds: 90,
        exercise: pickExercise(18),
      },
      {
        id: 're-9',
        position: 3,
        sets: 3,
        reps: 15,
        rest_seconds: 60,
        exercise: pickExercise(25),
      },
    ],
  },
];

