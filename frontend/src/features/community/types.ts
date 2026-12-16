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
  display_name?: string | null;
  avatar_url?: string | null;
  training?: boolean;
  friend_relation?: FriendRelation;
  distance_label: string;
  muscle_group: MuscleGroupRef | null;
  accepts_requests: boolean;
  request_status: 'sent' | 'received' | null;
};

export type RequestStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export type RequestUserRef = {
  user_id: string;
  username: string;
  avatar_url?: string | null;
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
  avatar_url?: string | null;
  is_friend?: boolean;
  sessions_together: number;
  last_trained_at: string | null;
};

export type InviteAcceptResponse = {
  workout: WorkoutStartResponse;
  shared_session_id: string;
  partner: RequestUserRef;
};

export type FriendRelation = 'none' | 'friend' | 'sent' | 'received';

export type FriendActivity = 'training' | 'visible' | 'offline';

export type UserCard = {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

export type Friend = UserCard & {
  activity: FriendActivity;
  muscle_group: MuscleGroupRef | null;
  sessions_together: number;
  last_trained_at: string | null;
  friends_since: string | null;
};

export type FriendRequest = {
  id: string;
  user: UserCard;
  created_at: string;
};

export type FriendRequests = {
  received: FriendRequest[];
  sent: FriendRequest[];
};

export type FriendRequestResult = {
  relation: FriendRelation;
  request_id: string | null;
};

export type UserSearchResult = UserCard & {
  relation: FriendRelation;
  request_id: string | null;
};

export type GroupRole = 'admin' | 'member';
export type GroupListScope = 'mine' | 'discover';

export type GroupUser = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

export type GroupMember = {
  user: GroupUser;
  role: GroupRole;
  joined_at: string;
};

export type GroupListItem = {
  id: string;
  name: string;
  description: string | null;
  is_public: boolean;
  member_count: number;
  is_member: boolean;
  my_role: GroupRole | null;
  invite_code: string | null;
  created_at: string;
};

export type GroupListResponse = {
  items: GroupListItem[];
  total: number;
};

export type GroupDetail = {
  id: string;
  name: string;
  description: string | null;
  is_public: boolean;
  invite_code: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  member_count: number;
  my_role: GroupRole | null;
  members: GroupMember[];
};

export type GroupFeedExercise = {
  id: number;
  name: string;
  muscle_group: MuscleGroupRef;
  completed_sets: number;
  total_volume_kg: number;
  max_weight_kg: number;
};

export type GroupFeedWorkout = {
  workout_id: string;
  user: GroupUser;
  routine_name: string | null;
  started_at: string;
  finished_at: string;
  duration_seconds: number;
  exercise_count: number;
  completed_sets: number;
  total_volume_kg: number;
  exercises: GroupFeedExercise[];
};

export type GroupFeedResponse = {
  items: GroupFeedWorkout[];
  total: number;
};

export type GroupRankingEntry = {
  rank: number;
  user: GroupUser;
  role: GroupRole;
  workouts_count: number;
  total_volume_kg: number;
  total_duration_seconds: number;
};

export type GroupWeeklyRanking = {
  group_id: string;
  week_start: string;
  week_end: string;
  items: GroupRankingEntry[];
};

export type GroupCreatePayload = {
  name: string;
  description?: string | null;
  is_public: boolean;
};

export type GroupUpdatePayload = {
  name?: string;
  description?: string | null;
  is_public?: boolean;
};

