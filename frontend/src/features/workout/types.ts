import type { MuscleGroup } from '@/features/exercises';

export type PreviousSet = {
  set_number: number;
  weight_kg: number;
  reps: number;
};

export type WorkoutExerciseInfo = {
  id: number;
  name: string;
  muscle_group: MuscleGroup;
  is_bodyweight: boolean;
  equipment?: string | null;
};

export type WorkoutStartExercise = {
  exercise: WorkoutExerciseInfo;
  position: number;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  previous: PreviousSet[];
};

export type WorkoutStartResponse = {
  id: string;
  routine_id: string | null;
  routine_name: string | null;
  started_at: string;
  exercises: WorkoutStartExercise[];
};

export type ActiveWorkoutRemote = {
  id: string;
  routine_id: string | null;
  routine_name: string | null;
  started_at: string;
};

export type PreviousSetsMap = Record<string, PreviousSet[]>;

export type FinishSetPayload = {
  set_number: number;
  weight_kg: number;
  reps: number;
  completed: boolean;
  is_drop?: boolean;
};

export type FinishExercisePayload = {
  exercise_id: number;
  position: number;
  rest_seconds: number;
  sets: FinishSetPayload[];
};

export type FinishWorkoutPayload = {
  finished_at: string;
  exercises: FinishExercisePayload[];
};

export type FinishWorkoutResponse = {
  id: string;
  duration_seconds: number;
  exercise_count: number;
  completed_sets: number;
  total_volume_kg: number;
  is_shared: boolean;
  records?: PersonalRecord[];
};

export type PersonalRecord = {
  exercise_id: number;
  exercise_name: string;
  weight_kg: number;
  reps: number;
};

export type SetEntry = {
  localId: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
  weightEdited?: boolean;
  repsEdited?: boolean;
  isDrop?: boolean;
};

export type ExerciseEntry = {
  localId: string;
  exercise: WorkoutExerciseInfo;
  restSeconds: number;
  targetReps?: number;
  previous: { setNumber: number; weightKg: number; reps: number }[];
  sets: SetEntry[];
};

export type RestState = {
  exerciseLocalId: string;
  setLocalId: string;
  endsAt: number;
  totalSeconds: number;
  notificationId?: string | null;
};

export type SharedPartner = {
  userId: string;
  username: string;
};

export type ActiveWorkoutState = {
  workoutId: string | null;
  routineId: string | null;
  routineName: string | null;
  startedAt: string | null;
  exercises: ExerciseEntry[];
  rest: RestState | null;
  sharedPartner: SharedPartner | null;
  pendingFinish: {
    workoutId: string;
    payload: FinishWorkoutPayload;
  } | null;
};
