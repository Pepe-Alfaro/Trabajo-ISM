import type { MuscleGroup } from '@/features/exercises';

export type RoutineSummary = {
  id: string;
  name: string;
  exercise_count: number;
  muscle_groups: string[];
  updated_at: string;
};

export type RoutineExerciseInfo = {
  id: number;
  name: string;
  muscle_group: MuscleGroup;
  is_bodyweight: boolean;
};

export type RoutineExercise = {
  id: string;
  position: number;
  sets: number;
  reps: number;
  rest_seconds: number;
  exercise: RoutineExerciseInfo;
};

export type RoutineDetail = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  exercises: RoutineExercise[];
};

export type RoutineExerciseInput = {
  exercise_id: number;
  sets: number;
  reps: number;
  rest_seconds: number;
};

export type RoutineUpsertPayload = {
  name: string;
  exercises: RoutineExerciseInput[];
};

export type RoutineExerciseDraft = {
  localKey: string;
  exercise: RoutineExerciseInfo;
  sets: number;
  reps: number;
  rest_seconds: number;
};

