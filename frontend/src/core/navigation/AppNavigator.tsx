import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/core/auth';
import { EmptyState, LoadingView, Screen } from '@/core/components';
import { useTheme } from '@/core/theme';
import { LoginScreen, RegisterScreen, WelcomeScreen } from '@/features/auth';
import {
  CommunityProvider,
  CommunityScreen,
  RequestsScreen,
  useCommunity,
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
import { useActiveWorkout } from '@/features/workout';

import type { AuthStackParamList, MainTabParamList, RootStackParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const RootStack = createNativeStackNavigator<RootStackParamList>();

function ActiveWorkoutPlaceholderScreen({
  navigation,
}: {
  navigation: { goBack: () => void };
}): React.JSX.Element {
  return (
    <Screen>
      <EmptyState
        icon="barbell-outline"
        title="Entrenamiento activo"
        message="La pantalla de entrenamiento activo se integrará cuando se incorpore el módulo workout."
        actionLabel="Volver"
        onAction={navigation.goBack}
      />
    </Screen>
  );
}

function ActiveWorkoutMiniBar({
  onPress,
}: {
  onPress: () => void;
}): React.JSX.Element | null {
  const { hasActive } = useActiveWorkout();
  const { colors, spacing } = useTheme();

  if (!hasActive) return null;

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.miniBar,
        {
          backgroundColor: colors.primary,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        },
      ]}
    >
      <View style={styles.miniBarLeft}>
        <Ionicons name="barbell" size={16} color={colors.primaryText} />
        <Text style={[styles.miniBarText, { color: colors.primaryText }]}>
          Entrenamiento en curso · Toca para volver
        </Text>
      </View>
      <Ionicons name="chevron-up" size={18} color={colors.primaryText} />
    </Pressable>
  );
}

function MainTabs({
  navigation,
}: {
  navigation: { navigate: (screen: keyof RootStackParamList) => void };
}): React.JSX.Element {
  const { colors } = useTheme();
  const { incomingCount } = useCommunity();

  return (
    <View style={styles.flex}>
      <View style={styles.flex}>
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.textMuted,
            tabBarStyle: {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
            },
            tabBarIcon: ({ color, size }) => {
              const iconMap: Record<keyof MainTabParamList, keyof typeof Ionicons.glyphMap> = {
                Routines: 'barbell-outline',
                History: 'time-outline',
                Progress: 'trending-up-outline',
                Community: 'people-outline',
                Profile: 'person-outline',
              };
              return <Ionicons name={iconMap[route.name]} size={size} color={color} />;
            },
          })}
        >
          <Tab.Screen
            name="Routines"
            component={RoutinesScreen}
            options={{ title: 'Rutinas' }}
          />
          <Tab.Screen
            name="History"
            component={HistoryScreen}
            options={{ title: 'Historial' }}
          />
          <Tab.Screen
            name="Progress"
            component={ProgressScreen}
            options={{ title: 'Progreso' }}
          />
          <Tab.Screen
            name="Community"
            component={CommunityScreen}
            options={{
              title: 'Comunidad',
              tabBarBadge: incomingCount > 0 ? incomingCount : undefined,
            }}
          />
          <Tab.Screen
            name="Profile"
            component={ProfileScreen}
            options={{ title: 'Perfil' }}
          />
        </Tab.Navigator>
      </View>

      <ActiveWorkoutMiniBar onPress={() => navigation.navigate('ActiveWorkout')} />
    </View>
  );
}

function AuthNavigator(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <AuthStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerShadowVisible: false,
      }}
    >
      <AuthStack.Screen
        name="Welcome"
        component={WelcomeScreen}
        options={{ headerShown: false }}
      />
      <AuthStack.Screen
        name="Login"
        component={LoginScreen}
        options={{ title: 'Iniciar sesión' }}
      />
      <AuthStack.Screen
        name="Register"
        component={RegisterScreen}
        options={{ title: 'Registrarse' }}
      />
    </AuthStack.Navigator>
  );
}

function RootNavigator(): React.JSX.Element {
  const { colors } = useTheme();

  return (
    <CommunityProvider>
      <RootStack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerShadowVisible: false,
        }}
      >
        <RootStack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <RootStack.Screen
          name="ActiveWorkout"
          component={ActiveWorkoutPlaceholderScreen}
          options={{ presentation: 'modal', title: 'Entrenamiento activo' }}
        />
        <RootStack.Screen
          name="RoutineDetail"
          component={RoutineDetailScreen}
          options={{ title: 'Detalle de rutina' }}
        />
        <RootStack.Screen
          name="RoutineEditor"
          component={RoutineEditorScreen}
          options={{ title: 'Rutina' }}
        />
        <RootStack.Screen
          name="WorkoutDetail"
          component={WorkoutDetailScreen}
          options={{ title: 'Detalle de entrenamiento' }}
        />
        <RootStack.Screen
          name="ExerciseProgress"
          component={ExerciseProgressScreen}
          options={{ title: 'Progreso' }}
        />
        <RootStack.Screen
          name="EditProfile"
          component={EditProfileScreen}
          options={{ title: 'Editar perfil' }}
        />
        <RootStack.Screen
          name="ChangePassword"
          component={ChangePasswordScreen}
          options={{ title: 'Cambiar contraseña' }}
        />
        <RootStack.Screen
          name="DeleteAccount"
          component={DeleteAccountScreen}
          options={{ title: 'Eliminar cuenta' }}
        />
        <RootStack.Screen
          name="Requests"
          component={RequestsScreen}
          options={{ title: 'Solicitudes' }}
        />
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

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  miniBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniBarText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
