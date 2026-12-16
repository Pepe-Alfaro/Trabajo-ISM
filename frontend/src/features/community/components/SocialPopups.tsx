import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet, Button, UserAvatar } from '@/core/components';
import { font, useTheme } from '@/core/theme';

export function Sheet({
  visible,
  onClose,
  children,
  header,
  dismissible = true,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  header?: React.ReactNode;
  dismissible?: boolean;
}): React.JSX.Element {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      handleGap={20}
      dismissible={dismissible}
      header={header}
    >
      {children}
    </BottomSheet>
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
  title: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
    marginTop: 2,
  },
  body: {
    ...font('400'),
    fontSize: 15,
    lineHeight: 22,
    marginTop: 16,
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
