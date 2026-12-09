import type { MuscleGroup } from '@/features/exercises';

export type ProgressExerciseSummary = {
  id: number;
  name: string;
  sessions: number;
  last_done_at: string;
};

export type ProgressMuscleGroupSection = {
  muscle_group: MuscleGroup;
  exercises: ProgressExerciseSummary[];
};

export type ProgressPoint = {
  workout_id: string;
  date: string;
  max_weight_kg: number;
  best_set_weight_kg: number;
  best_set_reps: number;
  estimated_1rm_kg: number;
  volume_kg: number;
};

export type ExerciseProgressResponse = {
  exercise: {
    id: number;
    name: string;
  };
  points: ProgressPoint[];
  best_kg: number | null;
  last_kg: number | null;
  has_weight_data: boolean;
};

