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
