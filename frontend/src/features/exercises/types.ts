export type MuscleGroup = {
  id: number;
  name: string;
};

export type ExerciseSummary = {
  id: number;
  name: string;
  muscle_group: MuscleGroup;
  equipment: string | null;
  is_bodyweight: boolean;
  is_custom?: boolean;
};

export type ExerciseDetail = ExerciseSummary & {
  description: string | null;
};

export type CreateExercisePayload = {
  name: string;
  muscle_group_id: number;
  equipment: string | null;
};

export type SearchExercisesParams = {
  q?: string;
  muscleGroupId?: number | null;
  limit?: number;
  offset?: number;
};

export type PaginatedExercisesResponse = {
  items: ExerciseSummary[];
  total: number;
};

export type ExercisePickerProps = {
  visible: boolean;
  multiple?: boolean;
  alreadySelectedIds?: number[];
  onConfirm: (exercises: ExerciseSummary[]) => void;
  onCancel: () => void;
};

