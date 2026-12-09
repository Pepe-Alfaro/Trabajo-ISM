import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import type { TrainingRequestItem } from '../types';

export function Sheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 16) + 12 },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Avatar({ name, size = 64 }: { name: string; size?: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primary },
      ]}
    >
      <Text style={[styles.avatarText, { color: colors.primaryText, fontSize: size * 0.4 }]}>
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

export function IncomingRequestSheet({
  request,
  busy,
  onAccept,
  onReject,
  onLater,
}: {
  request: TrainingRequestItem | null;
  busy: 'accept' | 'reject' | null;
  onAccept: () => void;
  onReject: () => void;
  onLater: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const details = [request?.from_muscle_group, request?.distance_label ? `a ${request.distance_label}` : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Sheet visible={request !== null} onClose={busy ? () => undefined : onLater}>
      {request ? (
        <>
          <View style={styles.header}>
            <Avatar name={request.from.username} />
            <View style={styles.headerText}>
              <Text style={[styles.overline, { color: colors.textMuted }]}>Solicitud para entrenar</Text>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                @{request.from.username}
              </Text>
              {details ? (
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{details}</Text>
              ) : null}
            </View>
          </View>
          {request.message ? (
            <View style={[styles.message, { backgroundColor: colors.surfaceVariant }]}>
              <Text style={[styles.messageText, { color: colors.text }]}>“{request.message}”</Text>
            </View>
          ) : null}
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Si aceptas, veréis en vuestro entreno por qué ejercicio va cada uno y cuándo está
            descansando.
          </Text>
          <View style={styles.actions}>
            <Button
              title="Aceptar"
              onPress={onAccept}
              loading={busy === 'accept'}
              disabled={busy !== null}
            />
            <Button
              title="Ahora no"
              variant="secondary"
              onPress={onReject}
              loading={busy === 'reject'}
              disabled={busy !== null}
            />
          </View>
        </>
      ) : null}
    </Sheet>
  );
}

export function PartnerJoinedSheet({
  username,
  onClose,
}: {
  username: string | null;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Sheet visible={username !== null} onClose={onClose}>
      {username ? (
        <>
          <View style={styles.centered}>
            <View style={styles.pair}>
              <Avatar name={username} size={56} />
              <View style={[styles.link, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="barbell" size={18} color={colors.primary} />
              </View>
            </View>
            <Text style={[styles.title, styles.centerText, { color: colors.text }]}>
              @{username} ha aceptado
            </Text>
            <Text style={[styles.body, styles.centerText, { color: colors.textSecondary }]}>
              Ya entrenáis juntos. En tu entreno verás por qué ejercicio va y cuándo está
              descansando.
            </Text>
          </View>
          <Button title="¡A entrenar!" onPress={onClose} />
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...font('700'),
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
  title: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  meta: {
    ...font('500'),
    fontSize: 14,
    marginTop: 2,
  },
  message: {
    borderRadius: 14,
    padding: 14,
    marginTop: 18,
  },
  messageText: {
    ...font('500'),
    fontSize: 15,
    lineHeight: 21,
  },
  body: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 22,
    marginTop: 16,
  },
  actions: {
    gap: 12,
    marginTop: 24,
  },
  centered: {
    alignItems: 'center',
    marginBottom: 24,
  },
  pair: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  link: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  centerText: {
    textAlign: 'center',
  },
});
