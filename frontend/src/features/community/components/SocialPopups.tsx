import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, UserAvatar } from '@/core/components';
import { font, useTheme } from '@/core/theme';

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

export function Avatar({
  name,
  url,
  size = 64,
}: {
  name: string;
  url?: string | null;
  size?: number;
}): React.JSX.Element {
  return <UserAvatar name={name} url={url} size={size} tone="primary" />;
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
