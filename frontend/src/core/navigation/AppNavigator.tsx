import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { useAuth } from '@/core/auth';
import { LoadingView, Screen } from '@/core/components';
import { useTheme } from '@/core/theme';
import { LoginScreen, RegisterScreen, WelcomeScreen } from '@/features/auth';
import {
  AddFriendsScreen,
  CommunityProvider,
  CommunityScreen,
  GroupDetailScreen,
  GroupEditorScreen,
  UserProfileScreen,
} from '@/features/community';
import { HistoryScreen, WorkoutDetailScreen } from '@/features/history';
import {
  ChangePasswordScreen,
  DeleteAccountScreen,
  EditProfileScreen,
  ProfileScreen,
} from '@/features/profile';
import { ExerciseProgressScreen, ProgressScreen } from '@/features/progress';
import {
  RoutineDetailScreen,
  RoutineEditorScreen,
  RoutinesScreen,
} from '@/features/routines';
import { HomeScreen } from '@/features/home';
import { ActiveWorkoutScreen } from '@/features/workout';

import { TabBar } from './TabBar';

import type { AuthStackParamList, MainTabParamList, RootStackParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

function MainTabs(): React.JSX.Element {
  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Routines" component={RoutinesScreen} />
      <Tab.Screen name="Community" component={CommunityScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function AuthNavigator(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <AuthStack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
    </AuthStack.Navigator>
  );
}

function RootNavigator(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <CommunityProvider>
      <RootStack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <RootStack.Screen name="MainTabs" component={MainTabs} />
        <RootStack.Screen
          name="ActiveWorkout"
          component={ActiveWorkoutScreen}
          options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
        />
        <RootStack.Screen name="RoutineDetail" component={RoutineDetailScreen} />
        <RootStack.Screen
          name="RoutineEditor"
          component={RoutineEditorScreen}
          options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
        />
        <RootStack.Screen name="WorkoutDetail" component={WorkoutDetailScreen} />
        <RootStack.Screen name="Progress" component={ProgressScreen} />
        <RootStack.Screen name="ExerciseProgress" component={ExerciseProgressScreen} />
        <RootStack.Screen name="AddFriends" component={AddFriendsScreen} />
        <RootStack.Screen name="GroupEditor" component={GroupEditorScreen} />
        <RootStack.Screen name="GroupDetail" component={GroupDetailScreen} />
        <RootStack.Screen name="UserProfile" component={UserProfileScreen} />
        <RootStack.Screen name="EditProfile" component={EditProfileScreen} />
        <RootStack.Screen name="ChangePassword" component={ChangePasswordScreen} />
        <RootStack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
      </RootStack.Navigator>
    </CommunityProvider>
  );
}

export function AppNavigator(): React.JSX.Element {
  const { status } = useAuth();
  const { colors, isDark } = useTheme();

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.primary,
    },
  };

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingView message="Comprobando sesión..." />
      </Screen>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      {status === 'authenticated' ? <RootNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
