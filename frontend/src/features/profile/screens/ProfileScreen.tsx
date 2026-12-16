import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import {
  ActionSheet,
  Button,
  ConfirmDialog,
  ErrorState,
  LargeTitle,
  LoadingView,
  Screen,
  SegmentedControl,
  UserAvatar,
  useToast,
} from '@/core/components';
import { formatNumber, formatRest } from '@/core/format';
import type { RootStackParamList } from '@/core/navigation/types';
import {
  REST_OPTIONS_SECONDS,
  type ThemePreference,
  useSettings,
  WEEKLY_GOAL_OPTIONS,
  WEIGHT_INCREMENT_OPTIONS,
} from '@/core/settings';
import { ACCENTS, font, useTheme } from '@/core/theme';
import { useActiveWorkout } from '@/features/workout';

import { getProfile, updateProfile } from '../api';
import type { UserProfile } from '../types';

type ProfileNavProp = NativeStackNavigationProp<RootStackParamList>;

type Picker = 'increment' | 'rest' | 'goal' | null;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{title}</Text>
      <View style={[styles.sectionCard, { backgroundColor: colors.surface }]}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  value,
  onPress,
  right,
  danger = false,
  first = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  first?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const tint = danger ? colors.danger : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.row,
        !first && {
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        pressed && onPress ? { backgroundColor: colors.surfaceVariant } : null,
      ]}
    >
      <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.textSecondary} />
      <Text style={[styles.rowLabel, { color: tint }]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={[styles.rowValue, { color: colors.textSecondary }]}>{value}</Text>
      ) : null}
      {right}
      {onPress && !right ? (
        <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
      ) : null}
    </Pressable>
  );
}

export function ProfileScreen(): React.JSX.Element {
  const navigation = useNavigation<ProfileNavProp>();
  const { user, setUser, logout } = useAuth();
  const { hasActive } = useActiveWorkout();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const settings = useSettings();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingPreference, setTogglingPreference] = useState(false);
  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [picker, setPicker] = useState<Picker>(null);

  const profileRef = useRef<UserProfile | null>(null);
  profileRef.current = profile;
  const userRef = useRef(user);
  userRef.current = user;

  const loadProfile = useCallback(
    async (isRefresh = false) => {
      const profile = profileRef.current;
      const user = userRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!profile) {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await getProfile();
        setProfile(data);
        setUser(data);
      } catch (err) {
        if (!profile && user) {
          setProfile({
            id: user.id,
            username: user.username,
            email: user.email,
            display_name: user.display_name,
            height_cm: user.height_cm ?? null,
            weight_kg: user.weight_kg ?? null,
            accepts_requests: user.accepts_requests ?? true,
            shares_workouts: user.shares_workouts ?? true,
            created_at: user.created_at ?? '',
            avatar_url: user.avatar_url ?? null,
          });
        } else if (!profile) {
          setError(isApiError(err) ? err.message : 'No se pudo cargar el perfil.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [setUser],
  );

  useFocusEffect(
    useCallback(() => {
      void loadProfile(false);
    }, [loadProfile]),
  );

  const handleTogglePreference = async (
    preference: 'accepts_requests' | 'shares_workouts',
    nextValue: boolean,
  ) => {
    if (!profile || togglingPreference) return;
    const previous = profile;
    setProfile({ ...profile, [preference]: nextValue });
    setTogglingPreference(true);
    try {
      const updated = await updateProfile({ [preference]: nextValue });
      setProfile(updated);
      setUser(updated);
    } catch (err) {
      setProfile(previous);
      showToast({
        message: isApiError(err) ? err.message : 'No se pudo actualizar la preferencia.',
        type: 'error',
      });
    } finally {
      setTogglingPreference(false);
    }
  };

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setLogoutDialogVisible(false);
    }
  };

  if (loading && !profile) {
    return (
      <Screen>
        <LargeTitle title="Perfil" />
        <LoadingView message="Cargando perfil..." />
      </Screen>
    );
  }

  if (error && !profile) {
    return (
      <Screen>
        <LargeTitle title="Perfil" />
        <ErrorState message={error} onRetry={() => void loadProfile(false)} />
      </Screen>
    );
  }

  const displayName = profile?.display_name || profile?.username || 'Usuario';
  const bodyStats = [
    profile?.height_cm ? `${formatNumber(profile.height_cm, 0)} cm` : null,
    profile?.weight_kg ? `${formatNumber(profile.weight_kg, 1)} kg` : null,
  ].filter(Boolean);

  const pickerConfig =
    picker === 'increment'
      ? {
          title: 'Incremento de peso',
          options: WEIGHT_INCREMENT_OPTIONS.map((value) => ({
            label: `${formatNumber(value, 2)} kg`,
            selected: value === settings.weightIncrement,
            onPress: () => settings.setWeightIncrement(value),
          })),
        }
      : picker === 'rest'
        ? {
            title: 'Descanso por defecto',
            options: REST_OPTIONS_SECONDS.map((value) => ({
              label: formatRest(value),
              selected: value === settings.defaultRestSeconds,
              onPress: () => settings.setDefaultRestSeconds(value),
            })),
          }
        : picker === 'goal'
          ? {
              title: 'Objetivo semanal',
              options: WEEKLY_GOAL_OPTIONS.map((value) => ({
                label: `${value} entrenos`,
                selected: value === settings.weeklyGoal,
                onPress: () => settings.setWeeklyGoal(value),
              })),
            }
          : null;

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadProfile(true)}
            tintColor={colors.primary}
          />
        }
      >
        <LargeTitle title="Perfil" style={styles.title} />

        <Pressable
          onPress={() => navigation.navigate('EditProfile')}
          accessibilityRole="button"
          accessibilityHint="Editar perfil"
          style={({ pressed }) => [
            styles.userCard,
            {
              backgroundColor: colors.surface,
              transform: [{ scale: pressed ? 0.985 : 1 }],
            },
          ]}
        >
          <UserAvatar
            name={displayName}
            url={user ? user.avatar_url : profile?.avatar_url}
            size={56}
            tone="primary"
          />
          <View style={styles.userText}>
            <Text style={[styles.userName, { color: colors.text }]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[styles.userMeta, { color: colors.textSecondary }]} numberOfLines={1}>
              @{profile?.username}
              {bodyStats.length > 0 ? ` · ${bodyStats.join(' · ')}` : ''}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </Pressable>

        <Section title="Entrenamiento">
          <Row
            first
            icon="add-circle-outline"
            label="Incremento de peso"
            value={`${formatNumber(settings.weightIncrement, 2)} kg`}
            onPress={() => setPicker('increment')}
          />
          <Row
            icon="timer-outline"
            label="Descanso por defecto"
            value={formatRest(settings.defaultRestSeconds)}
            onPress={() => setPicker('rest')}
          />
          <Row
            icon="flag-outline"
            label="Objetivo semanal"
            value={`${settings.weeklyGoal} entrenos`}
            onPress={() => setPicker('goal')}
          />
          <Row
            icon="pulse-outline"
            label="Vibraciones"
            right={
              <View style={styles.switchWrap}>
                <Switch
                  value={settings.haptics}
                  onValueChange={settings.setHaptics}
                  trackColor={{
                    false: colors.surfaceStrong,
                    true: colors.primary,
                  }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor={colors.surfaceStrong}
                  accessibilityLabel="Vibraciones"
                />
              </View>
            }
          />
        </Section>

        <Section title="Apariencia">
          <View style={styles.themeRow}>
            <SegmentedControl<ThemePreference>
              options={[
                { value: 'dark', label: 'Oscuro' },
                { value: 'light', label: 'Claro' },
                { value: 'system', label: 'Sistema' },
              ]}
              value={settings.theme}
              onChange={settings.setTheme}
            />
          </View>
          <View style={[styles.accentRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.accentLabel, { color: colors.text }]}>Color de acento</Text>
            <View style={styles.swatches}>
              {ACCENTS.map((accent) => {
                const selected = settings.accent === accent.id;
                const palette = isDark ? accent.dark : accent.light;
                return (
                  <Pressable
                    key={accent.id}
                    onPress={() => settings.setAccent(accent.id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={accent.label}
                    style={({ pressed }) => [
                      styles.swatchRing,
                      {
                        borderColor: selected ? palette.primary : 'transparent',
                        transform: [{ scale: pressed ? 0.92 : 1 }],
                      },
                    ]}
                  >
                    <View style={[styles.swatch, { backgroundColor: palette.primary }]}>
                      {selected ? (
                        <Ionicons name="checkmark" size={18} color={palette.primaryText} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Section>

        <Section title="Progreso y comunidad">
          <Row
            first
            icon="trending-up"
            label="Progreso por ejercicio"
            onPress={() => navigation.navigate('Progress')}
          />
          <Row
            icon="mail-unread-outline"
            label="Recibir invitaciones"
            right={
              <View style={styles.switchWrap}>
                <Switch
                  value={profile?.accepts_requests ?? true}
                  onValueChange={(value) => void handleTogglePreference('accepts_requests', value)}
                  disabled={togglingPreference}
                  trackColor={{
                    false: colors.surfaceStrong,
                    true: colors.primary,
                  }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor={colors.surfaceStrong}
                  accessibilityLabel="Recibir invitaciones para entrenar"
                />
              </View>
            }
          />
          <Row
            icon="eye-outline"
            label="Mostrar entrenos a amigos"
            right={
              <View style={styles.switchWrap}>
                <Switch
                  value={profile?.shares_workouts ?? true}
                  onValueChange={(value) => void handleTogglePreference('shares_workouts', value)}
                  disabled={togglingPreference}
                  trackColor={{
                    false: colors.surfaceStrong,
                    true: colors.primary,
                  }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor={colors.surfaceStrong}
                  accessibilityLabel="Mostrar mis entrenos a mis amigos"
                />
              </View>
            }
          />
        </Section>

        <Section title="Cuenta">
          <Row
            first
            icon="person-outline"
            label="Editar perfil"
            onPress={() => navigation.navigate('EditProfile')}
          />
          <Row
            icon="key-outline"
            label="Cambiar contraseña"
            onPress={() => navigation.navigate('ChangePassword')}
          />
          <Row
            icon="trash-outline"
            label="Eliminar cuenta"
            danger
            onPress={() => navigation.navigate('DeleteAccount')}
          />
        </Section>

        <Button
          title="Cerrar sesión"
          variant="secondary"
          onPress={() => setLogoutDialogVisible(true)}
          style={styles.logout}
        />
      </ScrollView>

      <ActionSheet
        visible={pickerConfig !== null}
        title={pickerConfig?.title}
        onClose={() => setPicker(null)}
        options={(pickerConfig?.options ?? []).map((option) => ({
          label: option.label,
          icon: option.selected ? 'checkmark' : undefined,
          tone: option.selected ? 'primary' : 'default',
          onPress: option.onPress,
        }))}
      />

      <ConfirmDialog
        visible={logoutDialogVisible}
        title="¿Cerrar sesión?"
        message={
          hasActive
            ? 'Tienes un entrenamiento activo; quedará guardado en tu móvil y podrás retomarlo al volver a iniciar sesión.'
            : '¿Seguro que quieres cerrar sesión en este dispositivo?'
        }
        confirmText="Cerrar sesión"
        cancelText="Cancelar"
        variant="danger"
        loading={loggingOut}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setLogoutDialogVisible(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  title: {
    marginBottom: 4,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 20,
  },
  userText: {
    flex: 1,
  },
  userName: {
    ...font('600'),
    fontSize: 19,
  },
  userMeta: {
    ...font('400'),
    fontSize: 14,
    marginTop: 2,
  },
  section: {
    marginTop: 24,
    marginHorizontal: 16,
  },
  sectionTitle: {
    ...font('600'),
    fontSize: 12,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionCard: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
  },
  rowLabel: {
    ...font('500'),
    flex: 1,
    fontSize: 16,
  },
  rowValue: {
    ...font('500'),
    fontSize: 15,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeRow: {
    padding: 8,
  },
  switchWrap: {
    height: 56,
    justifyContent: 'center',
  },
  accentRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 12,
  },
  accentLabel: {
    ...font('500'),
    fontSize: 16,
  },
  swatches: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  swatchRing: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logout: {
    marginTop: 28,
    marginHorizontal: 16,
  },
});
