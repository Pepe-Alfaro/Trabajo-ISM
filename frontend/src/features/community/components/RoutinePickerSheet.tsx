import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { pluralize } from '@/core/format';
import { font, useTheme } from '@/core/theme';
import { listRoutines } from '@/features/routines/api';
import type { RoutineSummary } from '@/features/routines/types';

import type { PartnerCandidate } from '../types';
import { LoadError } from './LoadError';
import { Avatar, Sheet } from './SocialPopups';

export type RoutineChoice = { kind: 'routine'; id: string } | { kind: 'free' } | { kind: 'new' };

export function RoutinePickerSheet({
  friend,
  onPick,
  onClose,
}: {
  friend: PartnerCandidate | null;
  onPick: (choice: RoutineChoice) => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [routines, setRoutines] = useState<RoutineSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!friend) return;
    let cancelled = false;
    setFailed(false);
    listRoutines()
      .then((items) => {
        if (!cancelled) setRoutines(items);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [friend, attempt]);

  const option = (
    key: string,
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    meta: string,
    choice: RoutineChoice,
    accent = false,
  ) => (
    <Pressable
      key={key}
      onPress={() => onPick(choice)}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? colors.surfaceStrong : colors.surfaceVariant },
      ]}
    >
      <View
        style={[
          styles.rowIcon,
          { backgroundColor: accent ? colors.primary : colors.surfaceStrong },
        ]}
      >
        <Ionicons name={icon} size={18} color={accent ? colors.primaryText : colors.text} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.rowMeta, { color: colors.textSecondary }]} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );

  return (
    <Sheet visible={friend !== null} onClose={onClose}>
      {friend ? (
        <>
          <View style={styles.header}>
            <Avatar name={friend.username} url={friend.avatar_url} size={44} />
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: colors.text }]}>¿Qué vais a entrenar?</Text>
              <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
                A ti y a @{friend.username} os saldrá la misma rutina.
              </Text>
            </View>
          </View>
          <ScrollView
            alwaysBounceVertical={false}
            style={styles.list}
            contentContainerStyle={styles.listContent}
          >
            {option('new', 'add', 'Crear rutina nueva', 'Diseñadla ahora y empezad', { kind: 'new' }, true)}
            {routines === null && failed ? (
              <LoadError
                message="No se han podido cargar tus rutinas."
                onRetry={() => setAttempt((n) => n + 1)}
              />
            ) : routines === null ? (
              <ActivityIndicator color={colors.primary} style={styles.loader} />
            ) : (
              routines.map((routine) =>
                option(
                  routine.id,
                  'barbell-outline',
                  routine.name,
                  [
                    pluralize(routine.exercise_count, 'ejercicio', 'ejercicios'),
                    routine.muscle_groups.slice(0, 2).join(', '),
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  { kind: 'routine', id: routine.id },
                ),
              )
            )}
            {option('free', 'flash-outline', 'Entreno libre', 'Sin rutina, añadís ejercicios sobre la marcha', {
              kind: 'free',
            })}
          </ScrollView>
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...font('700'),
    fontSize: 20,
  },
  subtitle: {
    ...font('400'),
    fontSize: 14,
    marginTop: 2,
  },
  list: {
    maxHeight: 420,
  },
  listContent: {
    gap: 8,
  },
  loader: {
    paddingVertical: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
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
});
