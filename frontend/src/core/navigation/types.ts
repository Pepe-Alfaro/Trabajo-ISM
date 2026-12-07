import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
};

export type MainTabParamList = {
  Routines: undefined;
  History: undefined;
  Progress: undefined;
  Community: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  ActiveWorkout: undefined;
  RoutineDetail: { routineId: string };
  RoutineEditor: { routineId?: string };
  WorkoutDetail: { workoutId: string };
  ExerciseProgress: { exerciseId: number; exerciseName?: string };
  EditProfile: undefined;
  ChangePassword: undefined;
  DeleteAccount: undefined;
  Requests: undefined;
};
