import type { MuscleGroup } from '@/features/exercises';

export type HistoryItem = {
  id: string;
  routine_name: string | null;
  started_at: string;
  duration_seconds: number;
  exercise_count: number;
  completed_sets: number;
  total_volume_kg: number;
  is_shared: boolean;
};

export type ListHistoryParams = {
  limit?: number;
  offset?: number;
};

export type PaginatedHistoryResponse = {
  items: HistoryItem[];
  total: number;
};

export type HistorySharedWith = {
  user_id: string | null;
  username: string;
};

export type WorkoutDetailSet = {
  set_number: number;
  weight_kg: number;
  reps: number;
  completed: boolean;
  is_drop?: boolean;
};

export type WorkoutDetailExerciseInfo = {
  id: number;
  name: string;
  muscle_group: MuscleGroup;
};

export type WorkoutDetailExercise = {
  position: number;
  exercise: WorkoutDetailExerciseInfo;
  sets: WorkoutDetailSet[];
};

export type WorkoutDetail = {
  id: string;
  routine_name: string | null;
  started_at: string;
  finished_at: string;
  duration_seconds: number;
  shared_with: HistorySharedWith | null;
  exercises: WorkoutDetailExercise[];
};

