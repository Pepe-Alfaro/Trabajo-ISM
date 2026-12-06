import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { useAuth } from '@/core/auth';
import {
  Button,
  ConfirmDialog,
  ErrorState,
  LoadingView,
  Screen,
  useToast,
} from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { useTheme } from '@/core/theme';
import { useActiveWorkout } from '@/features/workout';

import { getProfile, updateProfile } from '../api';
import type { UserProfile } from '../types';

type ProfileNavProp = NativeStackNavigationProp<RootStackParamList>;

export function ProfileScreen(): React.JSX.Element {
  const navigation = useNavigation<ProfileNavProp>();
  const { user, setUser, logout } = useAuth();
  const { hasActive } = useActiveWorkout();
  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [togglingRequests, setTogglingRequests] = useState(false);

  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadProfile = useCallback(
    async (isRefresh = false) => {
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
            created_at: user.created_at ?? '',
          });
        } else if (!profile) {
          setError(
            isApiError(err) ? err.message : 'No se pudo cargar el perfil.',
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profile, setUser, user],
  );

  useFocusEffect(
    useCallback(() => {
      void loadProfile(false);
    }, [loadProfile]),
  );

  const handleToggleAcceptsRequests = async (nextValue: boolean) => {
    if (!profile || togglingRequests) return;

    const previous = profile;
    setProfile({ ...profile, accepts_requests: nextValue });
    setTogglingRequests(true);

    try {
      const updated = await updateProfile({ accepts_requests: nextValue });
      setProfile(updated);
      setUser(updated);
    } catch (err) {
      setProfile(previous);
      showToast({
        message: isApiError(err)
          ? err.message
          : 'No se pudo actualizar la preferencia.',
        type: 'error',
      });
    } finally {
      setTogglingRequests(false);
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
        <LoadingView message="Cargando perfil..." />
      </Screen>
    );
  }

  if (error && !profile) {
    return (
      <Screen>
        <ErrorState message={error} onRetry={() => void loadProfile(false)} />
      </Screen>
    );
  }

  const displayName = profile?.display_name || profile?.username || 'Usuario';

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadProfile(true)}
            tintColor={colors.primary}
          />
        }
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: borderRadius.md,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: colors.primary + '18',
                  borderRadius: borderRadius.full,
                },
              ]}
            >
              <Ionicons name="person-outline" size={28} color={colors.primary} />
            </View>
            <View style={styles.identity}>
              <Text style={[styles.displayName, { color: colors.text }]}>
                {displayName}
              </Text>
              <Text style={[styles.username, { color: colors.textSecondary }]}>
                @{profile?.username}
              </Text>
              <Text style={[styles.email, { color: colors.textMuted }]}>
                {profile?.email}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.metricsRow,
              {
                borderTopColor: colors.border,
                marginTop: spacing.md,
                paddingTop: spacing.md,
              },
            ]}
          >
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                Altura
              </Text>
              <Text style={[styles.metricValue, { color: colors.text }]}>
                {profile?.height_cm ? `${profile.height_cm} cm` : '—'}
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
                Peso
              </Text>
              <Text style={[styles.metricValue, { color: colors.text }]}>
                {profile?.weight_kg ? `${profile.weight_kg} kg` : '—'}
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.card,
            styles.switchRow,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderRadius: borderRadius.md,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.switchTextCol}>
            <Text style={[styles.switchTitle, { color: colors.text }]}>
              Aceptar solicitudes para entrenar
            </Text>
            <Text style={[styles.switchSubtitle, { color: colors.textSecondary }]}>
              Permite que personas cercanas te envíen invitaciones cuando estés visible.
            </Text>
          </View>
          <Switch
            value={profile?.accepts_requests ?? true}
            onValueChange={(value) => void handleToggleAcceptsRequests(value)}
            disabled={togglingRequests}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        <View style={{ gap: spacing.sm }}>
          <Button
            title="Editar perfil"
            variant="secondary"
            onPress={() => navigation.navigate('EditProfile')}
            icon={<Ionicons name="create-outline" size={18} color={colors.text} />}
          />
          <Button
            title="Cambiar contraseña"
            variant="secondary"
            onPress={() => navigation.navigate('ChangePassword')}
            icon={<Ionicons name="key-outline" size={18} color={colors.text} />}
          />
          <Button
            title="Cerrar sesión"
            variant="secondary"
            onPress={() => setLogoutDialogVisible(true)}
            icon={<Ionicons name="log-out-outline" size={18} color={colors.text} />}
          />
          <Button
            title="Eliminar cuenta"
            variant="danger"
            onPress={() => navigation.navigate('DeleteAccount')}
            icon={<Ionicons name="trash-outline" size={18} color={colors.dangerText} />}
          />
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={logoutDialogVisible}
        title="Cerrar sesión"
        message={
          hasActive
            ? 'Tienes un entrenamiento activo; quedará guardado en tu móvil y podrás retomarlo al volver a iniciar sesión.'
            : '¿Seguro que quieres cerrar sesión en este dispositivo?'
        }
        confirmText="Cerrar sesión"
        cancelText="Cancelar"
        loading={loggingOut}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setLogoutDialogVisible(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  identity: {
    flex: 1,
    gap: 2,
  },
  displayName: {
    fontSize: 18,
    fontWeight: '700',
  },
  username: {
    fontSize: 14,
    fontWeight: '600',
  },
  email: {
    fontSize: 13,
  },
  metricsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
  },
  metricItem: {
    flex: 1,
    gap: 2,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  switchTextCol: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  switchSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
});
