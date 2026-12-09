import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { isApiError } from '@/core/api';
import { Button, EmptyState, ErrorState, LoadingView, NavBar, Screen, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';
import { setSharedPartner } from '@/features/workout';

import { acceptRequest, cancelRequest, listRequests, rejectRequest } from '../api';
import { useCommunity } from '../CommunityContext';
import type { TrainingRequestItem } from '../types';

type BoxTab = 'received' | 'sent';

export function RequestsScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const { colors, spacing, borderRadius } = useTheme();
  const { showToast } = useToast();
  const { reloadIncomingRequests, markAcceptedByMe, refreshSession } = useCommunity();

  const [tab, setTab] = useState<BoxTab>('received');
  const [items, setItems] = useState<TrainingRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRequests = useCallback(
    async (box: BoxTab, isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await listRequests(box);
        setItems(data);
      } catch (err) {
        setError(
          isApiError(err) ? err.message : 'No se pudieron cargar las solicitudes.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      void loadRequests(tab, false);
    }, [loadRequests, tab]),
  );

  const handleAccept = async (item: TrainingRequestItem) => {
    setBusyId(item.id);
    try {
      const res = await acceptRequest(item.id);
      markAcceptedByMe(res.shared_session_id);
      setSharedPartner({
        userId: res.partner.user_id,
        username: res.partner.username,
      });
      showToast({
        message: `Entrenando con @${res.partner.username}`,
        type: 'success',
      });
      await Promise.all([loadRequests(tab, true), reloadIncomingRequests(), refreshSession()]);
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        showToast({
          message: 'La solicitud ya no está disponible',
          type: 'error',
        });
        await Promise.all([loadRequests(tab, true), reloadIncomingRequests()]);
      } else {
        showToast({
          message: isApiError(err) ? err.message : 'No se pudo aceptar la solicitud.',
          type: 'error',
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item: TrainingRequestItem) => {
    setBusyId(item.id);
    try {
      await rejectRequest(item.id);
      showToast({ message: 'Solicitud rechazada', type: 'info' });
      await Promise.all([loadRequests(tab, true), reloadIncomingRequests()]);
    } catch (err) {
      showToast({
        message: isApiError(err) ? err.message : 'No se pudo rechazar la solicitud.',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (item: TrainingRequestItem) => {
    setBusyId(item.id);
    try {
      await cancelRequest(item.id);
      showToast({ message: 'Solicitud cancelada', type: 'info' });
      await Promise.all([loadRequests(tab, true), reloadIncomingRequests()]);
    } catch (err) {
      showToast({
        message: isApiError(err) ? err.message : 'No se pudo cancelar la solicitud.',
        type: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }: { item: TrainingRequestItem }) => {
    const otherUser = tab === 'received' ? item.from : item.to;
    const isPending = item.status === 'pending';
    const isBusy = busyId === item.id;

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
          <Text style={[styles.username, { color: colors.text }]}>
            @{otherUser.username}
          </Text>
          <Text style={[styles.statusTag, { color: colors.textMuted }]}>
            {item.status}
          </Text>
        </View>

        {item.distance_label || item.from_muscle_group ? (
          <Text style={[styles.meta, { color: colors.textSecondary, marginTop: 2 }]}>
            {[item.distance_label, item.from_muscle_group].filter(Boolean).join(' · ')}
          </Text>
        ) : null}

        {item.message ? (
          <Text style={[styles.message, { color: colors.text, marginTop: spacing.xs }]}>
            {item.message}
          </Text>
        ) : null}

        {isPending ? (
          <View style={[styles.actions, { marginTop: spacing.md, gap: spacing.sm }]}>
            {tab === 'received' ? (
              <>
                <Button
                  title="Rechazar"
                  variant="secondary"
                  onPress={() => void handleReject(item)}
                  disabled={isBusy}
                  style={styles.actionBtn}
                />
                <Button
                  title="Aceptar"
                  onPress={() => void handleAccept(item)}
                  loading={isBusy}
                  style={styles.actionBtn}
                />
              </>
            ) : (
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={() => void handleCancel(item)}
                loading={isBusy}
                style={styles.actionBtn}
              />
            )}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} title="Solicitudes" />
      <View
        style={[
          styles.tabs,
          {
            padding: spacing.sm,
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            gap: spacing.sm,
          },
        ]}
      >
        {(['received', 'sent'] as const).map((key) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              style={[
                styles.tabButton,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceVariant,
                  borderRadius: borderRadius.md,
                  paddingVertical: spacing.sm,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: active ? colors.primaryText : colors.textSecondary },
                ]}
              >
                {key === 'received' ? 'Recibidas' : 'Enviadas'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading && items.length === 0 ? (
        <LoadingView message="Cargando solicitudes..." />
      ) : error && items.length === 0 ? (
        <ErrorState message={error} onRetry={() => void loadRequests(tab, false)} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="mail-open-outline"
          message={
            tab === 'received'
              ? 'No tienes solicitudes recibidas.'
              : 'No has enviado ninguna solicitud.'
          }
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: spacing.md }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadRequests(tab, true)}
              tintColor={colors.primary}
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    ...font('700'),
  },
  card: {
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  username: {
    fontSize: 16,
    ...font('700'),
  },
  statusTag: {
    fontSize: 12,
    textTransform: 'uppercase',
    ...font('600'),
  },
  meta: {
    fontSize: 13,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
  },
  actionBtn: {
    flex: 1,
  },
});
