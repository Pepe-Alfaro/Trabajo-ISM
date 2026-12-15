import type { ExerciseProgressResponse, ProgressMuscleGroupSection } from './types';

export const MOCK_PROGRESS_SECTIONS: ProgressMuscleGroupSection[] = [
  {
    muscle_group: { id: 1, name: 'Pecho' },
    exercises: [
      {
        id: 1,
        name: 'Press banca con barra',
        sessions: 6,
        last_done_at: '2026-12-04T18:32:00Z',
      },
    ],
  },
  {
    muscle_group: { id: 2, name: 'Espalda' },
    exercises: [
      {
        id: 5,
        name: 'Dominadas pronas',
        sessions: 3,
        last_done_at: '2026-12-01T11:48:00Z',
      },
    ],
  },
  {
    muscle_group: { id: 3, name: 'Hombro' },
    exercises: [
      {
        id: 9,
        name: 'Press militar con barra',
        sessions: 1,
        last_done_at: '2026-12-04T18:32:00Z',
      },
    ],
  },
  {
    muscle_group: { id: 6, name: 'Cuádriceps' },
    exercises: [
      {
        id: 17,
        name: 'Sentadilla con barra',
        sessions: 4,
        last_done_at: '2026-11-28T17:25:00Z',
      },
    ],
  },
];

export const MOCK_EXERCISE_PROGRESS: Record<number, ExerciseProgressResponse> = {
  1: {
    exercise: { id: 1, name: 'Press banca con barra' },
    points: [
      { workout_id: 'w-01', date: '2026-10-20', max_weight_kg: 72.5, best_set_weight_kg: 72.5, best_set_reps: 6, estimated_1rm_kg: 87.0, volume_kg: 1740.0 },
      { workout_id: 'w-02', date: '2026-10-29', max_weight_kg: 75.0, best_set_weight_kg: 75.0, best_set_reps: 6, estimated_1rm_kg: 90.0, volume_kg: 1800.0 },
      { workout_id: 'w-03', date: '2026-11-08', max_weight_kg: 77.5, best_set_weight_kg: 77.5, best_set_reps: 6, estimated_1rm_kg: 93.0, volume_kg: 1860.0 },
      { workout_id: 'w-04', date: '2026-11-17', max_weight_kg: 80.0, best_set_weight_kg: 80.0, best_set_reps: 6, estimated_1rm_kg: 96.0, volume_kg: 1920.0 },
      { workout_id: 'w-05', date: '2026-11-26', max_weight_kg: 85.0, best_set_weight_kg: 85.0, best_set_reps: 6, estimated_1rm_kg: 102.0, volume_kg: 2040.0 },
      { workout_id: 'w-1111', date: '2026-12-04', max_weight_kg: 82.5, best_set_weight_kg: 82.5, best_set_reps: 6, estimated_1rm_kg: 99.0, volume_kg: 1980.0 },
    ],
    best_kg: 85.0,
    last_kg: 82.5,
    has_weight_data: true,
  },
  5: {
    exercise: { id: 5, name: 'Dominadas pronas' },
    points: [
      { workout_id: 'w-20', date: '2026-11-12', max_weight_kg: 0, best_set_weight_kg: 0, best_set_reps: 6, estimated_1rm_kg: 0.0, volume_kg: 0.0 },
      { workout_id: 'w-21', date: '2026-11-22', max_weight_kg: 0, best_set_weight_kg: 0, best_set_reps: 6, estimated_1rm_kg: 0.0, volume_kg: 0.0 },
      { workout_id: 'w-2222', date: '2026-12-01', max_weight_kg: 0, best_set_weight_kg: 0, best_set_reps: 6, estimated_1rm_kg: 0.0, volume_kg: 0.0 },
    ],
    best_kg: 0,
    last_kg: 0,
    has_weight_data: false,
  },
  9: {
    exercise: { id: 9, name: 'Press militar con barra' },
    points: [{ workout_id: 'w-1111', date: '2026-12-04', max_weight_kg: 50.0, best_set_weight_kg: 50.0, best_set_reps: 6, estimated_1rm_kg: 60.0, volume_kg: 1200.0 }],
    best_kg: 50.0,
    last_kg: 50.0,
    has_weight_data: true,
  },
  17: {
    exercise: { id: 17, name: 'Sentadilla con barra' },
    points: [
      { workout_id: 'w-30', date: '2026-11-01', max_weight_kg: 92.5, best_set_weight_kg: 92.5, best_set_reps: 6, estimated_1rm_kg: 111.0, volume_kg: 2220.0 },
      { workout_id: 'w-31', date: '2026-11-10', max_weight_kg: 97.5, best_set_weight_kg: 97.5, best_set_reps: 6, estimated_1rm_kg: 117.0, volume_kg: 2340.0 },
      { workout_id: 'w-32', date: '2026-11-19', max_weight_kg: 100.0, best_set_weight_kg: 100.0, best_set_reps: 6, estimated_1rm_kg: 120.0, volume_kg: 2400.0 },
      { workout_id: 'w-3333', date: '2026-11-28', max_weight_kg: 105.0, best_set_weight_kg: 105.0, best_set_reps: 6, estimated_1rm_kg: 126.0, volume_kg: 2520.0 },
    ],
    best_kg: 105.0,
    last_kg: 105.0,
    has_weight_data: true,
  },
};

