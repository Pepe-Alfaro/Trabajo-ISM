import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, SearchField } from '@/core/components';
import { formatRelativeDays, pluralize } from '@/core/format';
import { font, useTheme } from '@/core/theme';

import { listPartnerCandidates } from '../api';
import type { PartnerCandidate, WorkoutInvite } from '../types';
import { LoadError } from './LoadError';
import { Avatar, Sheet } from './SocialPopups';

const SEARCH_DEBOUNCE_MS = 300;

export function InviteFriendSheet({
  visible,
  routineName,
  subtitle,
  actionLabel = 'Invitar',
  onSelect,
  onClose,
}: {
  visible: boolean;
  routineName: string | null;
  subtitle?: string;
  actionLabel?: string;
  onSelect: (candidate: PartnerCandidate) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PartnerCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(
      () => {
        listPartnerCandidates(query)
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
      },
      query ? SEARCH_DEBOUNCE_MS : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, query, attempt]);

  const searching = query.trim().length > 0;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      header={
        <>
          <Text style={[styles.title, { color: colors.text }]}>Entrenar juntos</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {subtitle ??
              (routineName
                ? `Tu amigo empezará ${routineName} contigo y veréis el progreso del otro.`
                : 'Tu amigo se unirá a tu entreno y veréis el progreso del otro.')}
          </Text>
        </>
      }
    >
      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder="Buscar por usuario"
        style={styles.search}
      />
      <Text style={[styles.section, { color: colors.textMuted }]}>
        {searching ? 'Resultados' : 'Tus amigos'}
      </Text>
      <ScrollView
        alwaysBounceVertical={false}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
      >
        {loading && results.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : failed ? (
          <LoadError onRetry={() => setAttempt((n) => n + 1)} />
        ) : results.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            {searching
              ? 'No hay nadie con ese usuario.'
              : 'Aún no tienes amigos. Busca a tu amigo por su nombre de usuario.'}
          </Text>
        ) : (
          results.map((candidate) => (
            <Pressable
              key={candidate.user_id}
              onPress={() => onSelect(candidate)}
              accessibilityRole="button"
              accessibilityLabel={`${actionLabel} a ${candidate.username}`}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? colors.surfaceVariant : 'transparent' },
              ]}
            >
              <Avatar name={candidate.username} url={candidate.avatar_url} size={44} />
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                  @{candidate.username}
                </Text>
                <Text style={[styles.rowMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                  {candidate.sessions_together > 0
                    ? `${pluralize(candidate.sessions_together, 'entreno', 'entrenos')} juntos${
                        candidate.last_trained_at
                          ? ` · ${formatRelativeDays(new Date(candidate.last_trained_at)).toLowerCase()}`
                          : ''
                      }`
                    : (candidate.display_name ?? 'Nunca habéis entrenado juntos')}
                </Text>
              </View>
              <View style={[styles.invite, { backgroundColor: colors.primary }]}>
                <Text style={[styles.inviteText, { color: colors.primaryText }]}>{actionLabel}</Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </Sheet>
  );
}

export function IncomingInviteSheet({
  invite,
  hasActiveWorkout,
  busy,
  onAccept,
  onReject,
  onLater,
}: {
  invite: WorkoutInvite | null;
  hasActiveWorkout: boolean;
  busy: 'accept' | 'reject' | null;
  onAccept: (discardActive: boolean) => void;
  onReject: () => void;
  onLater: () => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    setConfirmDiscard(false);
  }, [invite?.id]);

  return (
    <Sheet visible={invite !== null} onClose={onLater} dismissible={busy === null}>
      {invite ? (
        <>
          <View style={styles.header}>
            <Avatar name={invite.from.username} url={invite.from.avatar_url} />
            <View style={styles.headerText}>
              <Text style={[styles.overline, { color: colors.textMuted }]}>Invitación</Text>
              <Text style={[styles.inviteTitle, { color: colors.text }]} numberOfLines={2}>
                @{invite.from.username} quiere entrenar contigo
              </Text>
            </View>
          </View>

          <View style={[styles.routine, { backgroundColor: colors.surfaceVariant }]}>
            <View style={[styles.routineIcon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="barbell" size={20} color={accent} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                {invite.routine_name ?? 'Entreno libre'}
              </Text>
              <Text style={[styles.rowMeta, { color: colors.textSecondary }]} numberOfLines={1}>
                {invite.exercise_count > 0
                  ? [pluralize(invite.exercise_count, 'ejercicio', 'ejercicios'), invite.muscle_groups.join(', ')]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Cada uno añade sus ejercicios'}
              </Text>
            </View>
          </View>

          {confirmDiscard ? (
            <View style={[styles.warning, { backgroundColor: colors.dangerSoft }]}>
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={[styles.warningText, { color: colors.text }]}>
                Tienes un entreno en curso. Se descartará para empezar este con @{invite.from.username}.
              </Text>
            </View>
          ) : (
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              Se te abrirá el mismo entreno con tus pesos de la última vez, y veréis por dónde va cada uno.
            </Text>
          )}

          <View style={styles.actions}>
            <Button
              title={confirmDiscard ? 'Descartar y entrenar juntos' : 'Entrenar juntos'}
              variant={confirmDiscard ? 'destructive' : 'primary'}
              loading={busy === 'accept'}
              disabled={busy !== null}
              onPress={() => {
                if (hasActiveWorkout && !confirmDiscard) {
                  setConfirmDiscard(true);
                  return;
                }
                onAccept(confirmDiscard);
              }}
            />
            <Button
              title={confirmDiscard ? 'Cancelar' : 'Ahora no'}
              variant="secondary"
              loading={busy === 'reject'}
              disabled={busy !== null}
              onPress={() => (confirmDiscard ? setConfirmDiscard(false) : onReject())}
            />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
  },
  subtitle: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 21,
    marginTop: 6,
  },
  search: {
    marginTop: 16,
  },
  section: {
    ...font('600'),
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 6,
  },
  list: {
    maxHeight: 320,
    marginHorizontal: -8,
  },
  loader: {
    marginVertical: 24,
  },
  empty: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderRadius: 14,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    ...font('600'),
    fontSize: 16,
  },
  rowMeta: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  invite: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inviteText: {
    ...font('600'),
    fontSize: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  headerText: {
    flex: 1,
  },
  overline: {
    ...font('600'),
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  inviteTitle: {
    ...font('700'),
    fontSize: 22,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  routine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 14,
    marginTop: 20,
  },
  routineIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 22,
    marginTop: 16,
  },
  warning: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 14,
    padding: 14,
    marginTop: 16,
  },
  warningText: {
    ...font('500'),
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    gap: 12,
    marginTop: 24,
  },
});
