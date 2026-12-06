import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/core/theme';

export interface ToastOptions {
  message: string;
  type?: 'success' | 'error' | 'info';
  duration?: number;
}

type ToastContextValue = {
  showToast: (options: ToastOptions) => void;
};

const ToastContext = createContext<ToastContextValue>({
  showToast: () => undefined,
});

export function ToastProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { colors, borderRadius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((options: ToastOptions) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    setToast(options);
    const duration = options.duration ?? 2800;
    timerRef.current = setTimeout(() => {
      setToast(null);
      timerRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const accentColor =
    toast?.type === 'error'
      ? colors.danger
      : toast?.type === 'success'
        ? colors.success
        : colors.primary;

  const iconName: keyof typeof Ionicons.glyphMap =
    toast?.type === 'error'
      ? 'close-circle'
      : toast?.type === 'success'
        ? 'checkmark-circle'
        : 'information-circle';

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          style={[styles.wrapper, { bottom: Math.max(insets.bottom, 16) + 16, paddingHorizontal: spacing.md }]}
        >
          <View
            style={[
              styles.toast,
              {
                backgroundColor: colors.card,
                borderColor: accentColor,
                borderRadius: borderRadius.md,
                paddingVertical: spacing.sm + 4,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Ionicons name={iconName} size={20} color={accentColor} style={styles.icon} />
            <Text style={[styles.message, { color: colors.text }]}>{toast.message}</Text>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    maxWidth: 440,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 6,
  },
  icon: {
    marginRight: 10,
  },
  message: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
});
