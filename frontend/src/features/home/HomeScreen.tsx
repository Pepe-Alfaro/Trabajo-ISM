import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/core/auth';
import {
  ActionSheet,
  Button,
  Card,
  ErrorState,
  Overline,
  Screen,
  useToast,
} from '@/core/components';
import {
  formatDayMonth,
  formatLongDate,
  formatMinutes,
  formatNumber,
  formatRelativeDays,
  greeting,
  pluralize,
  weekdayName,
} from '@/core/format';
import type { MainTabParamList, RootStackParamList } from '@/core/navigation/types';
import { useSettings } from '@/core/settings';
import { font, useTheme } from '@/core/theme';
import { startWorkout, useActiveWorkout } from '@/features/workout';

import { lastDoneFor, useTrainingOverview } from './overview';

type HomeNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

function SkeletonBlock({ width, height }: { width: number | `${number}%`; height: number }): React.JSX.Element {
  const { colors } = useTheme();
  return <View style={{ width, height, borderRadius: 8, backgroundColor: colors.surfaceVariant }} />;
}

function HomeSkeleton(): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.content} accessibilityLabel="Cargando resumen">
      <View style={styles.header}>
        <SkeletonBlock width={120} height={14} />
        <View style={{ height: 10 }} />
        <SkeletonBlock width={240} height={28} />
      </View>
      {[150, 140, 76].map((h, i) => (
        <View key={i} style={[styles.skeletonCard, { height: h, backgroundColor: colors.surface }]}>
          <SkeletonBlock width={100} height={12} />
          <View style={{ height: 14 }} />
          <SkeletonBlock width="100%" height={8} />
        </View>
      ))}
    </View>
  );
}

export function HomeScreen(): React.JSX.Element {
  const navigation = useNavigation<HomeNavProp>();
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const weeklyGoal = useSettings((state) => state.weeklyGoal);
  const { hasActive } = useActiveWorkout();
  const { data, loading, refreshing, error, reload } = useTrainingOverview();
  const [starting, setStarting] = useState(false);
  const [chooserVisible, setChooserVisible] = useState(false);

  const now = new Date();
  const name = user?.display_name?.trim() || user?.username || '';
  const firstName = name.split(' ')[0];
  const accent = isDark ? colors.primary : colors.primaryStrong;

  const begin = async (routineId: string | null) => {
    if (starting) return;
    setStarting(true);
    try {
      await startWorkout(routineId);
    } catch {
      showToast({ message: 'No se pudo empezar el entrenamiento', type: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const handleStart = () => {
    if (hasActive) {
      navigation.navigate('ActiveWorkout');
      return;
    }
    setChooserVisible(true);
  };

  if (loading && !data) {
    return (
      <Screen>
        <HomeSkeleton />
      </Screen>
    );
  }

  if (error && !data) {
    return (
      <Screen>
        <ErrorState
          title="Sin conexión"
          message="No hemos podido cargar tu resumen. Comprueba tu conexión e inténtalo de nuevo."
          onRetry={() => reload(false)}
        />
      </Screen>
    );
  }

  const week = data?.week;
  const filled = Math.min(week?.workouts ?? 0, weeklyGoal);
  const suggested = data?.suggested ?? null;
  const suggestedLast = suggested ? lastDoneFor(data, suggested.name) : null;
  const last = data?.lastWorkout ?? null;
  const lastDate = last ? new Date(last.started_at) : null;

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => reload(true)}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.header}>
          <Text style={[styles.date, { color: colors.textSecondary }]}>{formatLongDate(now)}</Text>
          <Text style={[styles.greeting, { color: colors.text }]} accessibilityRole="header">
            {greeting(now)}
            {firstName ? `, ${firstName}` : ''}
          </Text>
        </View>

        {week ? (
          <Card
            style={styles.card}
            onPress={() => navigation.navigate('History')}
            accessibilityLabel={`Esta semana: ${week.workouts} de ${weeklyGoal} entrenos, ${formatNumber(week.volumeKg, 0)} kg. Ver historial`}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Esta semana</Text>
              <Text style={[styles.muted, { color: colors.textSecondary }]}>
                {formatDayMonth(week.start)} – {formatDayMonth(week.end)}
              </Text>
            </View>
            <View style={styles.segments}>
              {Array.from({ length: weeklyGoal }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.segment,
                    { backgroundColor: i < filled ? colors.primary : colors.surfaceStrong },
                  ]}
                />
              ))}
            </View>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={[styles.statValue, { color: colors.text }]}>
                  {week.workouts}
                  <Text style={{ color: colors.textMuted }}> / {weeklyGoal}</Text>
                </Text>
                <Text style={[styles.statLabel, { color: colors.textSecondary }]}>entrenos</Text>
              </View>
              <View style={styles.stat}>
                <Text style={[styles.statValue, { color: colors.text }]}>
                  {formatNumber(week.volumeKg, 0)}
                  <Text style={[styles.unit, { color: colors.textSecondary }]}> kg</Text>
                </Text>
                <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                  volumen
                  {week.volumeChangePct !== null && week.volumeKg > 0 ? (
                    <Text style={{ color: week.volumeChangePct >= 0 ? accent : colors.danger }}>
                      {' · '}
                      {week.volumeChangePct >= 0 ? '+' : ''}
                      {formatNumber(week.volumeChangePct, 0)} %
                    </Text>
                  ) : null}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}

        {suggested ? (
          <Card
            style={styles.card}
            onPress={() => navigation.navigate('RoutineDetail', { routineId: suggested.id })}
            accessibilityLabel={`Siguiente sugerida: ${suggested.name}`}
          >
            <Overline>Siguiente sugerida</Overline>
            <View style={[styles.rowBetween, styles.suggestedRow]}>
              <View style={styles.flex}>
                <Text style={[styles.suggestedName, { color: colors.text }]} numberOfLines={1}>
                  {suggested.name}
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {pluralize(suggested.exercise_count, 'ejercicio', 'ejercicios')}
                  {' · '}
                  {suggestedLast ? formatRelativeDays(suggestedLast, now) : 'Sin hacer aún'}
                </Text>
              </View>
              <View style={[styles.chevron, { backgroundColor: colors.surfaceVariant }]}>
                <Ionicons name="chevron-forward" size={20} color={colors.text} />
              </View>
            </View>
            {suggested.muscle_groups.length > 0 ? (
              <Text style={[styles.muscles, { color: colors.textSecondary }]} numberOfLines={1}>
                {suggested.muscle_groups.join(' · ')}
              </Text>
            ) : null}
          </Card>
        ) : (
          <Card style={styles.card} onPress={() => navigation.navigate('RoutineEditor', {})}>
            <Overline>Empieza por aquí</Overline>
            <Text style={[styles.suggestedName, { color: colors.text, marginTop: 10 }]}>
              Crea tu primera rutina
            </Text>
          </Card>
        )}

        {last && lastDate ? (
          <Card
            style={styles.card}
            onPress={() => navigation.navigate('WorkoutDetail', { workoutId: last.id })}
            accessibilityLabel="Ver último entreno"
          >
            <Overline>Último entreno · {weekdayName(lastDate)}</Overline>
            <Text style={[styles.lastLine, { color: colors.text }]} numberOfLines={2}>
              {last.routine_name ?? 'Entreno libre'} · {formatMinutes(last.duration_seconds)} ·{' '}
              {formatNumber(last.total_volume_kg, 0)} kg
            </Text>
          </Card>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={hasActive ? 'Volver al entrenamiento' : 'Empezar entrenamiento'}
          onPress={handleStart}
          loading={starting}
          icon={<Ionicons name="play" size={16} color={colors.primaryText} />}
          style={styles.startButton}
        />
      </View>

      <ActionSheet
        visible={chooserVisible}
        title="Empezar entrenamiento"
        onClose={() => setChooserVisible(false)}
        options={[
          ...(suggested
            ? [
                {
                  label: suggested.name,
                  description: 'Siguiente sugerida',
                  icon: 'play' as const,
                  tone: 'primary' as const,
                  onPress: () => void begin(suggested.id),
                },
              ]
            : []),
          {
            label: 'Entreno libre',
            icon: 'flash-outline',
            onPress: () => void begin(null),
          },
          ...((data?.routines.length ?? 0) > 1
            ? [
                {
                  label: 'Elegir otra rutina',
                  icon: 'list-outline' as const,
                  onPress: () => navigation.navigate('Routines'),
                },
              ]
            : []),
        ]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  header: {
    paddingHorizontal: 4,
    paddingTop: 16,
    paddingBottom: 20,
  },
  date: {
    ...font('500'),
    fontSize: 14,
    marginBottom: 6,
  },
  greeting: {
    ...font('700'),
    fontSize: 28,
    letterSpacing: -0.5,
  },
  card: {
    marginBottom: 12,
  },
  skeletonCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    ...font('600'),
    fontSize: 16,
  },
  muted: {
    ...font('500'),
    fontSize: 14,
  },
  segments: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 18,
    marginBottom: 20,
  },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  statsRow: {
    flexDirection: 'row',
  },
  stat: {
    flex: 1,
  },
  statValue: {
    ...font('600'),
    fontSize: 28,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    ...font('500'),
    fontSize: 15,
  },
  statLabel: {
    ...font('500'),
    fontSize: 13,
    marginTop: 2,
  },
  suggestedRow: {
    marginTop: 10,
  },
  suggestedName: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
  },
  meta: {
    ...font('500'),
    fontSize: 15,
    marginTop: 4,
  },
  muscles: {
    ...font('400'),
    fontSize: 14,
    marginTop: 14,
  },
  chevron: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  lastLine: {
    ...font('600'),
    fontSize: 17,
    marginTop: 8,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  startButton: {
    minHeight: 60,
  },
});
