import type { WorkoutStartResponse } from '@/features/workout/types';

export type MuscleGroupRef = {
  id: number;
  name: string;
};

export type VisibilityStatus =
  | {
      visible: true;
      muscle_group: MuscleGroupRef | null;
      updated_at: string;
    }
  | {
      visible: false;
    };

export type VisibilityPayload = {
  lat: number;
  lon: number;
  muscle_group_id: number | null;
};

export type NearbyUser = {
  user_id: string;
  username: string;
  distance_label: string;
  muscle_group: MuscleGroupRef | null;
  accepts_requests: boolean;
  request_status: 'sent' | 'received' | null;
};

export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export type RequestUserRef = {
  user_id: string;
  username: string;
};

export type TrainingRequestItem = {
  id: string;
  from: RequestUserRef;
  to: RequestUserRef;
  message: string | null;
  status: RequestStatus;
  created_at: string;
  from_muscle_group: string | null;
  distance_label: string | null;
};

export type AcceptRequestResponse = {
  request_id: string;
  status: 'accepted';
  shared_session_id: string;
  partner: RequestUserRef;
};

export type PartnerStatus = 'training' | 'finished' | 'left';

export type LiveSet = {
  weight_kg: number | null;
  reps: number | null;
  completed: boolean;
};

export type LiveExercise = {
  name: string;
  sets: LiveSet[];
};

export type PartnerProgress = {
  workout_started_at: string;
  exercises: LiveExercise[];
  current_exercise: string | null;
  completed_sets: number;
  total_sets: number;
  resting_until: string | null;
  updated_at: string | null;
};

export type SharedSession = {
  id: string;
  partner: RequestUserRef;
  started_at: string;
  partner_status: PartnerStatus;
  partner_progress: PartnerProgress | null;
};

export type LiveProgressPayload = {
  exercises: LiveExercise[];
  current_exercise: string | null;
  completed_sets: number;
  total_sets: number;
  resting_until: string | null;
};

export type WorkoutInvite = {
  id: string;
  from: RequestUserRef;
  to: RequestUserRef;
  routine_name: string | null;
  exercise_count: number;
  muscle_groups: string[];
  status: RequestStatus;
  created_at: string;
};

export type PartnerCandidate = {
  user_id: string;
  username: string;
  display_name: string | null;
  sessions_together: number;
  last_trained_at: string | null;
};

export type InviteAcceptResponse = {
  workout: WorkoutStartResponse;
  shared_session_id: string;
  partner: RequestUserRef;
};
