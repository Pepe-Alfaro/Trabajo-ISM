import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { isApiError } from '@/core/api';
import { Button, EmptyState, ErrorState, LoadingView, NavBar, Screen } from '@/core/components';
import type { RootStackParamList } from '@/core/navigation/types';
import { font, useTheme } from '@/core/theme';
import { useActiveWorkout, useCurrentMuscleGroupId } from '@/features/workout';

import { getNearbyUsers, getVisibility } from '../api';
import { useCommunity } from '../CommunityContext';
import { SendRequestSheet } from '../components/SendRequestSheet';
import { VisibilityToggle } from '../components/VisibilityToggle';
import { getCurrentLocationCoords, isLocationError } from '../location';
import type { NearbyUser } from '../types';

type CommunityNavProp = NativeStackNavigationProp<RootStackParamList>;

const NEARBY_REFRESH_MS = 30_000;

export function CommunityScreen(): React.JSX.Element {
  const navigation = useNavigation<CommunityNavProp>();
  const { hasActive } = useActiveWorkout();
  const currentMuscleGroupId = useCurrentMuscleGroupId();
  const { colors, spacing, borderRadius } = useTheme();
  const { isVisible, setVisible: setIsVisible, incomingCount } = useCommunity();

  const [permissionDenied, setPermissionDenied] = useState(false);
  const [nearby, setNearby] = useState<NearbyUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<NearbyUser | null>(null);

  const loadCommunity = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const vis = await getVisibility();
      setIsVisible(vis.visible);
      if (!vis.visible) {
        setNearby([]);
        return;
      }
      const coords = await getCurrentLocationCoords({ allowCached: true });
      const users = await getNearbyUsers(coords.lat, coords.lon);
      setNearby(users);
    } catch (err) {
      if (isApiError(err) && err.code === 'MUST_BE_VISIBLE') {
        setIsVisible(false);
        setNearby([]);
      } else if (isLocationError(err) && err.code === 'permission') {
        setPermissionDenied(true);
      } else if (isLocationError(err)) {
        setError(err.message);
      } else {
        setError(
          isApiError(err)
            ? err.message
            : 'No se pudieron cargar las personas cercanas.',
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [setIsVisible]);

  useFocusEffect(
    useCallback(() => {
      void loadCommunity(false);
    }, [loadCommunity]),
  );

  useEffect(() => {
    if (!isVisible) return;
    const intervalId = setInterval(() => {
      void loadCommunity(false);
    }, NEARBY_REFRESH_MS);
    return () => clearInterval(intervalId);
  }, [isVisible, loadCommunity]);

  const handleRequestSent = (userId: string) => {
    setNearby((prev) =>
      prev.map((item) =>
        item.user_id === userId ? { ...item, request_status: 'sent' } : item,
      ),
    );
  };

  const renderUserCard = ({ item }: { item: NearbyUser }) => {
    const buttonDisabled = item.request_status !== null || !item.accepts_requests;
    const buttonTitle =
      item.request_status === 'sent'
        ? 'Solicitud enviada'
        : item.request_status === 'received'
          ? 'Te envió solicitud'
          : !item.accepts_requests
            ? 'No acepta solicitudes'
            : 'Proponer entrenar';

    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: borderRadius.md,
            padding: spacing.md,
            marginBottom: spacing.sm,
          },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.userInfo}>
            <Text style={[styles.username, { color: colors.text }]}>
              @{item.username}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {item.distance_label}
              {item.muscle_group ? ` · ${item.muscle_group.name}` : ''}
            </Text>
          </View>
        </View>

        <Button
          title={buttonTitle}
          variant={buttonDisabled ? 'secondary' : 'primary'}
          disabled={buttonDisabled}
          onPress={() => setSelectedUser(item)}
          style={{ marginTop: spacing.sm }}
        />
      </View>
    );
  };

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} title="Comunidad" />
      <View
        style={[
          styles.topBar,
          {
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm + 4,
          },
        ]}
      >
        <VisibilityToggle
          workoutActive={hasActive}
          muscleGroupId={currentMuscleGroupId}
          onVisibilityChange={(nextVisible) => {
            setIsVisible(nextVisible);
            if (nextVisible) {
              setPermissionDenied(false);
              void loadCommunity(false);
            } else {
              setNearby([]);
            }
          }}
          onPermissionDenied={() => setPermissionDenied(true)}
        />

        <Pressable
          onPress={() => navigation.navigate('Requests')}
          style={[
            styles.requestsButton,
            {
              backgroundColor: colors.surfaceVariant,
              borderColor: colors.border,
              borderRadius: borderRadius.full,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs + 2,
            },
          ]}
        >
          <Ionicons name="mail-outline" size={16} color={colors.text} />
          <Text style={[styles.requestsText, { color: colors.text }]}>
            Solicitudes
          </Text>
          {incomingCount > 0 ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.primary, borderRadius: borderRadius.full },
              ]}
            >
              <Text style={[styles.badgeText, { color: colors.primaryText }]}>
                {incomingCount}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {loading && nearby.length === 0 ? (
        <LoadingView message="Buscando gente entrenando cerca..." />
      ) : error && nearby.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadCommunity(false)} />
      ) : permissionDenied ? (
        <EmptyState
          icon="location-outline"
          title="Sin permiso de ubicación"
          message="Necesitamos acceso a tu ubicación para mostrarte personas entrenando en tu gimnasio."
          actionLabel="Abrir ajustes"
          onAction={() => void Linking.openSettings()}
        />
      ) : !isVisible ? (
        <EmptyState
          icon="eye-off-outline"
          title="No eres visible"
          message="Hazte visible para ver a otros"
        />
      ) : nearby.length === 0 ? (
        <EmptyState
          icon="people-outline"
          message="No hay nadie entrenando cerca"
          actionLabel="Actualizar"
          onAction={() => void loadCommunity(true)}
        />
      ) : (
        <FlatList
          data={nearby}
          keyExtractor={(item) => item.user_id}
          renderItem={renderUserCard}
          contentContainerStyle={{ padding: spacing.md }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadCommunity(true)}
              tintColor={colors.primary}
            />
          }
        />
      )}

      <SendRequestSheet
        visible={selectedUser !== null}
        targetUser={selectedUser}
        onSent={handleRequestSent}
        onClose={() => setSelectedUser(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  requestsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 6,
  },
  requestsText: {
    fontSize: 13,
    ...font('600'),
  },
  badge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    ...font('700'),
  },
  card: {
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userInfo: {
    flex: 1,
    gap: 2,
  },
  username: {
    fontSize: 16,
    ...font('700'),
  },
  meta: {
    fontSize: 13,
  },
});
