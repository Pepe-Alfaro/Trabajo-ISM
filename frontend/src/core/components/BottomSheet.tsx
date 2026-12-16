import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDragToDismiss, useReducedMotion } from '@/core/hooks';
import { useTheme } from '@/core/theme';

const DRAWER = Easing.bezier(0.32, 0.72, 0, 1);
const ENTER_MS = 320;
const EXIT_MS = 220;

export type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  onExited?: () => void;
  children: React.ReactNode;
  header?: React.ReactNode;
  dismissible?: boolean;
  bottomInset?: number;
  handleGap?: number;
  style?: StyleProp<ViewStyle>;
};

export function BottomSheet({
  visible,
  onClose,
  onExited,
  children,
  header,
  dismissible = true,
  bottomInset = 12,
  handleGap = 18,
  style,
}: BottomSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const backdrop = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(reducedMotion ? 0 : 1)).current;
  const heightRef = useRef(Dimensions.get('window').height);
  const closingRef = useRef(false);
  const enteredRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onExitedRef = useRef(onExited);
  const wasMountedRef = useRef(false);

  const { offset, backdropOpacity, panHandlers, onLayout } = useDragToDismiss({
    enabled: dismissible,
    initialOffset: Dimensions.get('window').height,
    onDismissStart: () => {
      closingRef.current = true;
      Animated.timing(backdrop, { toValue: 0, duration: EXIT_MS, useNativeDriver: true }).start();
    },
    onDismiss: () => {
      enteredRef.current = false;
      setMounted(false);
      onCloseRef.current();
    },
  });

  const overlayOpacity = useMemo(
    () => Animated.multiply(backdrop, backdropOpacity),
    [backdrop, backdropOpacity],
  );

  useEffect(() => {
    onCloseRef.current = onClose;
    onExitedRef.current = onExited;
  }, [onClose, onExited]);

  useEffect(() => {
    if (Platform.OS !== 'ios' && wasMountedRef.current && !mounted) onExitedRef.current?.();
    wasMountedRef.current = mounted;
  }, [mounted]);

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      setMounted(true);
      return;
    }
    enteredRef.current = false;
    if (!mounted) return;
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: EXIT_MS, useNativeDriver: true }),
      reducedMotion
        ? Animated.timing(fade, { toValue: 0, duration: EXIT_MS, useNativeDriver: true })
        : Animated.timing(offset, {
            toValue: heightRef.current,
            duration: EXIT_MS,
            easing: DRAWER,
            useNativeDriver: true,
          }),
    ]).start(() => setMounted(false));
  }, [visible, mounted, backdrop, offset, fade, reducedMotion]);

  const enter = (height: number) => {
    heightRef.current = height;
    if (!visible || closingRef.current || enteredRef.current) return;
    enteredRef.current = true;
    if (reducedMotion) {
      offset.setValue(0);
      fade.setValue(0);
    } else {
      offset.setValue(height);
      fade.setValue(1);
    }
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 1, duration: ENTER_MS, useNativeDriver: true }),
      reducedMotion
        ? Animated.timing(fade, { toValue: 1, duration: ENTER_MS, useNativeDriver: true })
        : Animated.timing(offset, {
            toValue: 0,
            duration: ENTER_MS,
            easing: DRAWER,
            useNativeDriver: true,
          }),
    ]).start();
  };

  const close = () => {
    if (dismissible) onClose();
  };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
      onDismiss={() => onExitedRef.current?.()}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.overlay, opacity: overlayOpacity },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Cerrar"
          />
        </Animated.View>
        <Animated.View
          {...(header ? null : panHandlers)}
          onLayout={(event) => {
            onLayout(event);
            enter(event.nativeEvent.layout.height);
          }}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(insets.bottom, 16) + bottomInset + 8,
              opacity: fade,
              transform: [{ translateY: offset }],
            },
            style,
          ]}
        >
          <View {...(header ? panHandlers : null)}>
            <View style={[styles.grab, { marginBottom: handleGap - 10 }]}>
              <View style={[styles.handle, { backgroundColor: colors.surfaceStrong }]} />
            </View>
            {header}
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
  },
  grab: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
});
