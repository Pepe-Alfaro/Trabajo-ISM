import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { NavBar, Overline, Screen, SearchField, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { acceptFriendRequest, deleteFriendRequest, searchUsers, sendFriendRequest } from '../api';
import { useCommunity } from '../CommunityContext';
import { LoadError } from '../components/LoadError';
import { PersonRow, PillButton } from '../components/PersonRow';
import type { FriendRelation, UserSearchResult } from '../types';

const SEARCH_DEBOUNCE_MS = 300;

export function AddFriendsScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { friendRequests, reloadFriendRequests } = useCommunity();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const term = query.trim();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!term) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      searchUsers(term)
        .then((items) => {
          if (cancelled) return;
          setResults(items);
          setFailed(false);
        })
        .catch(() => {
          if (cancelled) return;
          setResults([]);
          setFailed(true);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term, attempt]);

  const updateResult = (userId: string, relation: FriendRelation, requestId: string | null) => {
    setResults((prev) =>
      prev.map((item) =>
        item.user_id === userId ? { ...item, relation, request_id: requestId } : item,
      ),
    );
  };

  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id);
    try {
      await action();
      await reloadFriendRequests();
    } catch {
      showToast({ message: 'No se pudo completar la acción', type: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleAction = (person: UserSearchResult) => {
    void run(person.user_id, async () => {
      if (person.relation === 'none') {
        const result = await sendFriendRequest(person.user_id);
        updateResult(person.user_id, result.relation, result.request_id);
      } else if (person.relation === 'received' && person.request_id) {
        await acceptFriendRequest(person.request_id);
        updateResult(person.user_id, 'friend', person.request_id);
        showToast({ message: `Ahora @${person.username} y tú sois amigos`, type: 'success' });
      } else if (person.relation === 'sent' && person.request_id) {
        await deleteFriendRequest(person.request_id);
        updateResult(person.user_id, 'none', null);
      }
    });
  };

  const actionFor = (person: UserSearchResult) => {
    if (person.relation === 'friend') {
      return <Ionicons name="checkmark-circle" size={22} color={colors.primaryStrong} />;
    }
    const labels: Record<Exclude<FriendRelation, 'friend'>, string> = {
      none: 'Añadir',
      sent: 'Enviada',
      received: 'Aceptar',
    };
    return (
      <PillButton
        label={labels[person.relation]}
        tone={person.relation === 'sent' ? 'neutral' : 'primary'}
        disabled={busyId === person.user_id}
        onPress={() => handleAction(person)}
      />
    );
  };

  const metaFor = (relation: FriendRelation) =>
    relation === 'friend'
      ? 'Ya sois amigos'
      : relation === 'sent'
        ? 'Solicitud enviada · toca para cancelar'
        : relation === 'received'
          ? 'Quiere ser tu amigo'
          : 'Usuario de Lift';

  return (
    <Screen>
      <NavBar onBack={() => navigation.goBack()} title="Añadir amigos" />
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Busca por usuario o nombre"
          autoFocus
          style={styles.search}
        />

        {term ? (
          <>
            <Overline style={styles.section}>Resultados</Overline>
            <View style={[styles.group, { backgroundColor: colors.surface }]}>
              {loading && results.length === 0 ? (
                <ActivityIndicator color={colors.textMuted} style={styles.loader} />
              ) : failed ? (
                <LoadError onRetry={() => setAttempt((n) => n + 1)} />
              ) : results.length === 0 ? (
                <Text style={[styles.empty, { color: colors.textSecondary }]}>
                  No hay nadie con ese nombre.
                </Text>
              ) : (
                results.map((person, index) => (
                  <PersonRow
                    key={person.user_id}
                    first={index === 0}
                    name={person.display_name}
                    username={person.username}
                    avatarUrl={person.avatar_url}
                    meta={metaFor(person.relation)}
                    right={actionFor(person)}
                  />
                ))
              )}
            </View>
          </>
        ) : (
          <>
            {friendRequests.received.length > 0 ? (
              <>
                <Overline style={styles.section}>Te han enviado solicitud</Overline>
                <View style={[styles.group, { backgroundColor: colors.surface }]}>
                  {friendRequests.received.map((request, index) => (
                    <PersonRow
                      key={request.id}
                      first={index === 0}
                      name={request.user.display_name}
                      username={request.user.username}
                      avatarUrl={request.user.avatar_url}
                      meta="Quiere ser tu amigo"
                      right={
                        <PillButton
                          label="Aceptar"
                          disabled={busyId === request.id}
                          onPress={() =>
                            void run(request.id, async () => {
                              await acceptFriendRequest(request.id);
                            })
                          }
                        />
                      }
                    />
                  ))}
                </View>
              </>
            ) : null}
            {friendRequests.sent.length > 0 ? (
              <>
                <Overline style={styles.section}>Pendientes de respuesta</Overline>
                <View style={[styles.group, { backgroundColor: colors.surface }]}>
                  {friendRequests.sent.map((request, index) => (
                    <PersonRow
                      key={request.id}
                      first={index === 0}
                      name={request.user.display_name}
                      username={request.user.username}
                      avatarUrl={request.user.avatar_url}
                      meta="Solicitud enviada"
                      right={
                        <PillButton
                          label="Cancelar"
                          tone="neutral"
                          disabled={busyId === request.id}
                          onPress={() =>
                            void run(request.id, async () => {
                              await deleteFriendRequest(request.id);
                            })
                          }
                        />
                      }
                    />
                  ))}
                </View>
              </>
            ) : null}
            <View style={styles.tip}>
              <Ionicons name="search" size={28} color={colors.textFaint} />
              <Text style={[styles.tipText, { color: colors.textSecondary }]}>
                Pídele a tu amigo su nombre de usuario. Lo tiene en su Perfil, debajo de su nombre.
              </Text>
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 32,
  },
  search: {
    marginHorizontal: 16,
    marginTop: 4,
  },
  section: {
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 8,
  },
  group: {
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: 'hidden',
  },
  loader: {
    paddingVertical: 24,
  },
  empty: {
    ...font('400'),
    fontSize: 14,
    padding: 16,
  },
  tip: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 40,
    paddingTop: 40,
  },
  tipText: {
    ...font('400'),
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
