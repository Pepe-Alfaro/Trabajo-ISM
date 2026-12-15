import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog, useToast, UserAvatar } from '@/core/components';
import { formatClock } from '@/core/format';
import { font, useTheme } from '@/core/theme';

import { useOptionalCommunity } from '../CommunityContext';
import { PartnerSheet } from './PartnerSheet';

const STALE_AFTER_MS = 90_000;

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function PartnerCard(): React.JSX.Element | null {
  const community = useOptionalCommunity();
  const session = community?.session ?? null;
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const accent = isDark ? colors.primary : colors.primaryStrong;
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const progress = session?.partner_progress ?? null;
  const restingUntil = progress?.resting_until ? new Date(progress.resting_until).getTime() : null;
  const now = useNow(session !== null);
  const targetPercent =
    progress && progress.total_sets > 0
      ? (progress.completed_sets / progress.total_sets) * 100
      : 0;
  const fill = useRef(new Animated.Value(targetPercent)).current;

  useEffect(() => {
    Animated.timing(fill, {
      toValue: targetPercent,
      duration: 400,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [fill, targetPercent]);

  if (!community || !session) return null;

  const refreshSession = community.refreshSession;

  const username = session.partner.username;
  const status = session.partner_status;
  const resting = restingUntil !== null && restingUntil > now;
  const stale =
    progress?.updated_at !== null &&
    progress?.updated_at !== undefined &&
    now - new Date(progress.updated_at).getTime() > STALE_AFTER_MS;

  let headline: string;
  let detail: string | null = null;
  if (status === 'left') {
    headline = `@${username} ha salido de la sesión`;
  } else if (status === 'finished') {
    headline = `@${username} ha terminado su entreno`;
  } else if (!progress?.updated_at) {
    headline = 'Esperando a que empiece…';
  } else if (resting && restingUntil !== null) {
    headline = `Descansando · ${formatClock(Math.ceil((restingUntil - now) / 1000))}`;
    detail = progress.current_exercise ? `Siguiente: ${progress.current_exercise}` : null;
  } else if (progress.current_exercise) {
    headline = progress.current_exercise;
    detail = stale
      ? 'Sin conexión hace un rato'
      : progress.total_sets > 0
        ? null
        : 'Haciendo series';
  } else {
    headline = 'Ha completado todas sus series';
  }


  const handleLeave = async () => {
    setLeaving(true);
    try {
      await community.leaveSession();
      setConfirmLeave(false);
      showToast({
        message: `Has dejado de entrenar con @${username}`,
        type: 'info',
      });
    } catch {
      showToast({ message: 'No se pudo salir de la sesión', type: 'error' });
    } finally {
      setLeaving(false);
    }
  };

  const ended = status !== 'training';

  return (
    <>
      <Pressable
        onPress={() => setExpanded(true)}
        accessibilityRole="button"
        accessibilityHint="Ver el entreno de tu compañero"
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: ended ? colors.surface : colors.primarySoft,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          },
        ]}
      >
        <View
          style={[
            styles.avatar,
            { backgroundColor: ended ? colors.surfaceStrong : colors.primary },
          ]}
        >
          <UserAvatar
            name={username}
            url={session.partner.avatar_url}
            size={44}
            tone={ended ? 'neutral' : 'primary'}
          />
          {status === 'training' && !stale ? (
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: colors.success,
                  borderColor: colors.background,
                },
              ]}
            />
          ) : null}
        </View>
        <View style={styles.text}>
          <Text
            style={[styles.overline, { color: ended ? colors.textMuted : accent }]}
            numberOfLines={1}
          >
            {ended ? 'Sesión terminada' : `Entrenando con @${username}`}
          </Text>
          <Text style={[styles.headline, { color: colors.text }]} numberOfLines={1}>
            {headline}
          </Text>
          {detail ? (
            <Text style={[styles.detail, { color: colors.textSecondary }]} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
          {status === 'training' && progress && progress.total_sets > 0 ? (
            <View style={styles.progressRow}>
              <View style={[styles.track, { backgroundColor: colors.surfaceStrong }]}>
                <Animated.View
                  style={[
                    styles.fill,
                    {
                      width: fill.interpolate({
                        inputRange: [0, 100],
                        outputRange: ['0%', '100%'],
                      }),
                      backgroundColor: accent,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.count, { color: colors.textSecondary }]}>
                {progress.completed_sets}/{progress.total_sets}
              </Text>
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={() => (ended ? community.dismissSession() : setConfirmLeave(true))}
          accessibilityRole="button"
          accessibilityLabel={ended ? 'Cerrar' : 'Salir de la sesión compartida'}
          hitSlop={6}
          style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Ionicons
            name={ended ? 'close' : 'exit-outline'}
            size={20}
            color={colors.textSecondary}
          />
        </Pressable>
      </Pressable>

      <PartnerSheet
        visible={expanded}
        session={session}
        now={now}
        onClose={() => setExpanded(false)}
        onRefresh={refreshSession}
        onLeave={() => {
          setExpanded(false);
          setConfirmLeave(true);
        }}
      />

      <ConfirmDialog
        visible={confirmLeave}
        title={`¿Dejar de entrenar con @${username}?`}
        message="Dejaréis de ver el progreso del otro. Tu entreno sigue en marcha y se guardará como compartido."
        confirmText="Salir de la sesión"
        cancelText="Seguir juntos"
        variant="danger"
        loading={leaving}
        onConfirm={() => void handleLeave()}
        onCancel={() => setConfirmLeave(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 4,
    borderRadius: 18,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  text: {
    flex: 1,
  },
  overline: {
    ...font('600'),
    fontSize: 12,
  },
  headline: {
    ...font('600'),
    fontSize: 16,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  detail: {
    ...font('400'),
    fontSize: 13,
    marginTop: 2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  count: {
    ...font('500'),
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
