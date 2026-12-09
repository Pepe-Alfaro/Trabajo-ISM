import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Register: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Routines: undefined;
  History: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  ActiveWorkout: undefined;
  RoutineDetail: { routineId: string };
  RoutineEditor: { routineId?: string };
  WorkoutDetail: { workoutId: string };
  Progress: undefined;
  ExerciseProgress: { exerciseId: number; exerciseName?: string };
  Community: undefined;
  EditProfile: undefined;
  ChangePassword: undefined;
  DeleteAccount: undefined;
  Requests: undefined;
};
