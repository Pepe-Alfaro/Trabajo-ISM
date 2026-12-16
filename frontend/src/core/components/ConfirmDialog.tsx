import React, { useLayoutEffect } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDragToDismiss } from '@/core/hooks';
import { font, useTheme } from '@/core/theme';

import { Button } from './Button';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'default' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  variant = 'default',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): React.JSX.Element {
  const { colors, borderRadius } = useTheme();
  const insets = useSafeAreaInsets();
  const { offset, backdropOpacity, panHandlers, onLayout } = useDragToDismiss({
    enabled: !loading,
    onDismiss: onCancel,
  });

  useLayoutEffect(() => {
    if (visible) offset.setValue(0);
  }, [visible, offset]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={loading ? undefined : onCancel}
    >
      <View style={styles.backdrop}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.overlay, opacity: backdropOpacity },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={loading ? undefined : onCancel} />
        </Animated.View>
        <Animated.View
          {...panHandlers}
          onLayout={onLayout}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: borderRadius.xl + 4,
              borderTopRightRadius: borderRadius.xl + 4,
              paddingBottom: Math.max(insets.bottom, 16) + 20,
              transform: [{ translateY: offset }],
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>

          <View style={styles.actions}>
            <Button
              title={confirmText}
              variant={variant === 'danger' ? 'destructive' : 'primary'}
              onPress={onConfirm}
              loading={loading}
            />
            <Button
              title={cancelText}
              variant="secondary"
              onPress={onCancel}
              disabled={loading}
            />
          </View>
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
  sheet: {
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 18,
  },
  title: {
    ...font('700'),
    fontSize: 24,
    letterSpacing: -0.3,
  },
  message: {
    ...font('400'),
    fontSize: 16,
    lineHeight: 23,
    marginTop: 10,
    marginBottom: 24,
    maxWidth: 300,
  },
  actions: {
    gap: 12,
  },
});
