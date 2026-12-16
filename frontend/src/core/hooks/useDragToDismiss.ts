import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  type GestureResponderHandlers,
  type LayoutChangeEvent,
} from 'react-native';

const EXIT_MS = 220;
const FLICK_VELOCITY = 0.5;
const DRAG_SLOP = 10;

export type DragToDismissOptions = {
  onDismiss: () => void;
  onDismissStart?: () => void;
  enabled?: boolean;
  initialOffset?: number;
};

export function useDragToDismiss({
  onDismiss,
  onDismissStart,
  enabled = true,
  initialOffset = 0,
}: DragToDismissOptions): {
  offset: Animated.Value;
  backdropOpacity: Animated.AnimatedInterpolation<number>;
  panHandlers: GestureResponderHandlers;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const offset = useRef(new Animated.Value(initialOffset)).current;
  const [height, setHeight] = useState(() => Dimensions.get('window').height);
  const heightRef = useRef(height);
  const backdropOpacity = useMemo(
    () =>
      offset.interpolate({
        inputRange: [0, Math.max(1, height)],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    [offset, height],
  );
  const latest = useRef({ onDismiss, onDismissStart, enabled });

  useEffect(() => {
    latest.current = { onDismiss, onDismissStart, enabled };
  }, [onDismiss, onDismissStart, enabled]);

  const { panHandlers } = useMemo(() => {
    const settle = () =>
      Animated.spring(offset, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 0,
        speed: 18,
      }).start();

    return PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.enabled,
      onMoveShouldSetPanResponder: (_, g) =>
        latest.current.enabled && g.dy > DRAG_SLOP && g.dy > Math.abs(g.dx),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => offset.setValue(g.dy > 0 ? g.dy : g.dy * 0.15),
      onPanResponderTerminate: settle,
      onPanResponderRelease: (_, g) => {
        const farEnough = g.dy > heightRef.current * 0.3;
        const flicked = g.dy > DRAG_SLOP && g.vy > FLICK_VELOCITY;
        if (!latest.current.enabled || (!farEnough && !flicked)) {
          settle();
          return;
        }
        latest.current.onDismissStart?.();
        Animated.timing(offset, {
          toValue: heightRef.current,
          duration: EXIT_MS,
          easing: Easing.bezier(0.32, 0.72, 0, 1),
          useNativeDriver: true,
        }).start(() => latest.current.onDismiss());
      },
    });
  }, [offset]);

  const onLayout = (event: LayoutChangeEvent) => {
    heightRef.current = event.nativeEvent.layout.height;
    setHeight(event.nativeEvent.layout.height);
  };

  return { offset, backdropOpacity, panHandlers, onLayout };
}
