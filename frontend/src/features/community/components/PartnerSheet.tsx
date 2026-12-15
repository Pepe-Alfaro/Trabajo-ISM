import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, UserAvatar } from '@/core/components';
import { formatClock, formatNumber } from '@/core/format';
import { font, useTheme } from '@/core/theme';

import type { LiveExercise, SharedSession } from '../types';

const DETAIL_REFRESH_MS = 4_000;
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 0.6;
const DISMISS_OVERSCROLL = 60;

function formatAgo(seconds: number): string {
  if (seconds < 10) return 'ahora mismo';
  if (seconds < 60) return `hace ${seconds} s`;
  return `hace ${Math.floor(seconds / 60)} min`;
}

function setLabel(weight: number | null, reps: number | null): string {
  const kg = weight === null ? null : weight > 0 ? `${formatNumber(weight, 2)} kg` : 'Peso corporal';
  if (kg && reps !== null) return `${kg} × ${reps}`;
  if (kg) return kg;
  if (reps !== null) return `${reps} reps`;
  return '—';
}

function ExerciseBlock({
  exercise,
  current,
}: {
  exercise: LiveExercise;
  current: boolean;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const done = exercise.sets.filter((s) => s.completed).length;
  const finished = exercise.sets.length > 0 && done === exercise.sets.length;
  return (
    <View
      style={[
        styles.exercise,
        { backgroundColor: current ? colors.primarySoft : colors.surfaceVariant },
      ]}
    >
      <View style={styles.exerciseHeader}>
        <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={2}>
          {exercise.name}
        </Text>
        {current ? (
          <View style={[styles.nowBadge, { backgroundColor: colors.primary }]}>
            <Text style={[styles.nowText, { color: colors.primaryText }]}>Ahora</Text>
          </View>
        ) : finished ? (
          <Ionicons name="checkmark-circle" size={20} color={accent} />
        ) : (
          <Text style={[styles.exerciseCount, { color: colors.textMuted }]}>
            {done}/{exercise.sets.length}
          </Text>
        )}
      </View>
      {exercise.sets.map((set, index) => (
        <View
          key={index}
          style={[styles.setRow, { borderTopColor: current ? colors.surfaceStrong : colors.border }]}
        >
          <Text style={[styles.setNumber, { color: colors.textMuted }]}>{index + 1}</Text>
          <Text
            style={[
              styles.setValue,
              { color: set.completed ? colors.text : colors.textFaint },
            ]}
          >
            {setLabel(set.weight_kg, set.reps)}
          </Text>
          {set.completed ? (
            <Ionicons name="checkmark" size={18} color={accent} />
          ) : (
            <View style={[styles.pending, { borderColor: colors.surfaceStrong }]} />
          )}
        </View>
      ))}
    </View>
  );
}

export function PartnerSheet({
  visible,
  session,
  now,
  onClose,
  onRefresh,
  onLeave,
}: {
  visible: boolean;
  session: SharedSession;
  now: number;
  onClose: () => void;
  onRefresh: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const translateY = useRef(new Animated.Value(height)).current;
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (visible) translateY.setValue(height);
  }, [visible, height, translateY]);

  const { dismiss, settle, panHandlers } = useMemo(() => {
    const settle = () => {
      Animated.spring(translateY, {
        toValue: 0,
        damping: 32,
        stiffness: 320,
        mass: 1,
        useNativeDriver: false,
      }).start();
    };
    const dismiss = () => {
      Animated.timing(translateY, {
        toValue: height,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (finished) onCloseRef.current();
      });
    };
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        const flicked = g.dy > 0 && g.vy > DISMISS_VELOCITY;
        const draggedFar = g.dy > DISMISS_DISTANCE && g.vy > -DISMISS_VELOCITY;
        if (flicked || draggedFar) dismiss();
        else settle();
      },
      onPanResponderTerminate: settle,
    });
    return { dismiss, settle, panHandlers: responder.panHandlers };
  }, [height, translateY]);

  useEffect(() => {
    if (!visible) return;
    onRefresh();
    const id = setInterval(onRefresh, DETAIL_REFRESH_MS);
    return () => clearInterval(id);
  }, [visible, onRefresh]);

  const progress = session.partner_progress;
  const username = session.partner.username;
  const restingUntil = progress?.resting_until ? new Date(progress.resting_until).getTime() : null;
  const resting = restingUntil !== null && restingUntil > now;
  const elapsed = progress
    ? Math.max(0, Math.floor((now - new Date(progress.workout_started_at).getTime()) / 1000))
    : 0;
  const updatedAgo = progress?.updated_at
    ? Math.max(0, Math.floor((now - new Date(progress.updated_at).getTime()) / 1000))
    : null;
  const exercises = progress?.exercises ?? [];
  const volume = exercises.reduce(
    (acc, ex) =>
      acc +
      ex.sets.reduce(
        (sum, s) => (s.completed && s.weight_kg && s.reps ? sum + s.weight_kg * s.reps : sum),
        0,
      ),
    0,
  );
  const currentIndex = exercises.findIndex((ex) => ex.sets.some((s) => !s.completed));
  const status = session.partner_status;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onShow={settle}
      onRequestClose={dismiss}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable style={styles.dismissArea} onPress={dismiss} accessibilityLabel="Cerrar" />
        <Animated.View
          style={[styles.sheet, { backgroundColor: colors.surface, transform: [{ translateY }] }]}
        >
          <View {...panHandlers} style={styles.dragArea}>
            <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
            <View style={styles.header}>
              <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
                <UserAvatar name={username} url={session.partner.avatar_url} size={52} tone="primary" />
              </View>
              <View style={styles.headerText}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                  @{username}
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  {status === 'training'
                    ? `Entrenando · ${formatClock(elapsed)}`
                    : status === 'finished'
                      ? 'Ha terminado su entreno'
                      : 'Ha salido de la sesión'}
                </Text>
              </View>
              <Pressable
                onPress={dismiss}
                accessibilityRole="button"
                accessibilityLabel="Cerrar"
                hitSlop={8}
                style={[styles.closeButton, { backgroundColor: colors.surfaceVariant }]}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            alwaysBounceVertical={false}
            style={styles.scroll}
            contentContainerStyle={{ paddingBottom: Platform.OS === 'ios' ? 6 : insets.bottom + 4 }}
            showsVerticalScrollIndicator={false}
            onScrollEndDrag={(e) => {
              if (e.nativeEvent.contentOffset.y < -DISMISS_OVERSCROLL) dismiss();
            }}
          >
            {status === 'training' ? (
              <View
                style={[
                  styles.hero,
                  { backgroundColor: resting ? colors.surfaceVariant : colors.primarySoft },
                ]}
              >
                <Text style={[styles.heroLabel, { color: resting ? colors.textSecondary : accent }]}>
                  {resting ? 'Descansando' : progress?.current_exercise ? 'Haciendo ahora' : 'Estado'}
                </Text>
                <Text style={[styles.heroValue, { color: colors.text }]} numberOfLines={2}>
                  {resting && restingUntil !== null
                    ? formatClock(Math.ceil((restingUntil - now) / 1000))
                    : (progress?.current_exercise ??
                      (progress?.updated_at ? 'Todas las series hechas' : 'Aún no ha empezado'))}
                </Text>
                {resting && progress?.current_exercise ? (
                  <Text style={[styles.heroDetail, { color: colors.textSecondary }]}>
                    Siguiente: {progress.current_exercise}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {progress ? (
              <View style={styles.stats}>
                <View style={[styles.stat, { backgroundColor: colors.surfaceVariant }]}>
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Series</Text>
                  <Text style={[styles.statValue, { color: colors.text }]}>
                    {progress.completed_sets}
                    <Text style={{ color: colors.textMuted }}>/{progress.total_sets}</Text>
                  </Text>
                </View>
                <View style={[styles.stat, { backgroundColor: colors.surfaceVariant }]}>
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Volumen</Text>
                  <Text style={[styles.statValue, { color: colors.text }]}>
                    {formatNumber(volume, 0)}
                    <Text style={[styles.statUnit, { color: colors.textMuted }]}> kg</Text>
                  </Text>
                </View>
                <View style={[styles.stat, { backgroundColor: colors.surfaceVariant }]}>
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Ejercicios</Text>
                  <Text style={[styles.statValue, { color: colors.text }]}>{exercises.length}</Text>
                </View>
              </View>
            ) : null}

            {exercises.length > 0 ? (
              <View style={styles.exercises}>
                {exercises.map((exercise, index) => (
                  <ExerciseBlock
                    key={`${exercise.name}-${index}`}
                    exercise={exercise}
                    current={status === 'training' && index === currentIndex}
                  />
                ))}
              </View>
            ) : status === 'training' ? (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                Cuando @{username} empiece a registrar series las verás aquí.
              </Text>
            ) : null}

            {updatedAgo !== null && status === 'training' ? (
              <Text style={[styles.updated, { color: colors.textFaint }]}>
                Actualizado {formatAgo(updatedAgo)}
              </Text>
            ) : null}

            {status === 'training' ? (
              <Button
                title="Salir de la sesión"
                variant="dangerGhost"
                size="md"
                onPress={onLeave}
              />
            ) : null}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  dragArea: {
    paddingTop: 10,
    paddingBottom: 18,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...font('700'),
    fontSize: 22,
    letterSpacing: -0.3,
  },
  meta: {
    ...font('500'),
    fontSize: 14,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  hero: {
    borderRadius: 20,
    padding: 18,
  },
  heroLabel: {
    ...font('600'),
    fontSize: 13,
  },
  heroValue: {
    ...font('700'),
    fontSize: 28,
    letterSpacing: -0.5,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  heroDetail: {
    ...font('500'),
    fontSize: 14,
    marginTop: 4,
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  stat: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
  },
  statLabel: {
    ...font('500'),
    fontSize: 12,
  },
  statValue: {
    ...font('600'),
    fontSize: 20,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  statUnit: {
    ...font('500'),
    fontSize: 13,
  },
  exercises: {
    gap: 10,
    marginTop: 18,
  },
  exercise: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  exerciseName: {
    ...font('600'),
    flex: 1,
    fontSize: 16,
  },
  exerciseCount: {
    ...font('500'),
    fontSize: 13,
  },
  nowBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  nowText: {
    ...font('700'),
    fontSize: 12,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 40,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  setNumber: {
    ...font('600'),
    width: 18,
    fontSize: 13,
  },
  setValue: {
    ...font('500'),
    flex: 1,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  pending: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  empty: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 24,
  },
  updated: {
    ...font('400'),
    fontSize: 12,
    textAlign: 'center',
    marginTop: 16,
  },
});
