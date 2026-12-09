export type UserProfile = {
  id: string;
  username: string;
  email: string;
  display_name: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  accepts_requests: boolean;
  created_at: string;
  avatar_url: string | null;
};

export type UpdateProfilePayload = {
  username?: string;
  email?: string;
  display_name?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  accepts_requests?: boolean;
};

export type ChangePasswordPayload = {
  current_password: string;
  new_password: string;
};

export type DeleteAccountPayload = {
  password: string;
};
