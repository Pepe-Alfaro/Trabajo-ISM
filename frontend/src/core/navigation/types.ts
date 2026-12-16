import type { NavigatorScreenParams } from '@react-navigation/native';

import type { PartnerCandidate } from '@/features/community/types';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Routines: undefined;
  Community: undefined;
  History: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  ActiveWorkout: undefined;
  RoutineDetail: { routineId: string };
  RoutineEditor: { routineId?: string; trainWith?: PartnerCandidate };
  WorkoutDetail: { workoutId: string };
  Progress: undefined;
  ExerciseProgress: { exerciseId: number; exerciseName?: string };
  AddFriends: undefined;
  GroupEditor: { groupId: string; name: string } | undefined;
  GroupDetail: { groupId: string };
  UserProfile: { userId: string };
  EditProfile: undefined;
  ChangePassword: undefined;
  DeleteAccount: undefined;
};
