import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { isApiError } from '@/core/api';
import { Button, useToast } from '@/core/components';
import { font, useTheme } from '@/core/theme';

import { sendRequest } from '../api';
import type { NearbyUser } from '../types';

export type SendRequestSheetProps = {
  visible: boolean;
  targetUser: NearbyUser | null;
  onSent: (userId: string) => void;
  onClose: () => void;
};

const MAX_MESSAGE_LENGTH = 200;

function mapSendErrorMessage(code: string, fallback: string): string {
  switch (code) {
    case 'RECEIVER_NOT_AVAILABLE':
      return 'Ya no está disponible';
    case 'REQUESTS_DISABLED':
      return 'No acepta solicitudes';
    case 'REQUEST_ALREADY_PENDING':
      return 'Ya hay una solicitud pendiente';
    default:
      return fallback;
  }
}

export function SendRequestSheet({
  visible,
  targetUser,
  onSent,
  onClose,
}: SendRequestSheetProps): React.JSX.Element {
  const { colors, borderRadius, spacing } = useTheme();
  const { showToast } = useToast();

  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (visible) {
      setMessage('');
    }
  }, [visible, targetUser?.user_id]);

  const handleSend = async () => {
    if (!targetUser || sending) return;
    setSending(true);
    try {
      await sendRequest(targetUser.user_id, message);
      showToast({
        message: `Solicitud enviada a @${targetUser.username}`,
        type: 'success',
      });
      onSent(targetUser.user_id);
      onClose();
    } catch (err) {
      const errorMsg = isApiError(err)
        ? mapSendErrorMessage(err.code, err.message)
        : 'No se pudo enviar la solicitud.';
      showToast({ message: errorMsg, type: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={sending ? undefined : onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={styles.backdrop}
          onPress={sending ? undefined : onClose}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.card,
                borderTopLeftRadius: borderRadius.lg,
                borderTopRightRadius: borderRadius.lg,
                borderColor: colors.border,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[styles.title, { color: colors.text }]}>
              Proponer entrenar
            </Text>

            {targetUser ? (
              <Text
                style={[
                  styles.subtitle,
                  { color: colors.textSecondary, marginTop: spacing.xs },
                ]}
              >
                Para @{targetUser.username} · {targetUser.distance_label}
                {targetUser.muscle_group ? ` · ${targetUser.muscle_group.name}` : ''}
              </Text>
            ) : null}

            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Mensaje opcional (ej. ¿Hacemos pecho juntos?)"
              placeholderTextColor={colors.textMuted}
              maxLength={MAX_MESSAGE_LENGTH}
              multiline
              style={[
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: borderRadius.md,
                  padding: spacing.md,
                  marginTop: spacing.md,
                },
              ]}
            />

            <Text style={[styles.counter, { color: colors.textMuted, marginTop: spacing.xs }]}>
              {message.length}/{MAX_MESSAGE_LENGTH}
            </Text>

            <View style={[styles.actions, { marginTop: spacing.md, gap: spacing.sm }]}>
              <Button
                title="Cancelar"
                variant="secondary"
                onPress={onClose}
                disabled={sending}
                style={styles.actionBtn}
              />
              <Button
                title="Enviar"
                onPress={() => void handleSend()}
                loading={sending}
                style={styles.actionBtn}
              />
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopWidth: 1,
  },
  title: {
    fontSize: 18,
    ...font('700'),
  },
  subtitle: {
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    minHeight: 88,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  counter: {
    fontSize: 12,
    textAlign: 'right',
  },
  actions: {
    flexDirection: 'row',
  },
  actionBtn: {
    flex: 1,
  },
});
