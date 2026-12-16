import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Animated, Text } from 'react-native';

import { holdDrag } from '@/testing/drag';

import { useDragToDismiss } from '..';

function Panel(): React.JSX.Element {
  const { offset, backdropOpacity, panHandlers, onLayout } = useDragToDismiss({
    onDismiss: () => undefined,
  });
  return (
    <>
      <Animated.View testID="fondo" style={{ opacity: backdropOpacity }} />
      <Animated.View
        testID="panel"
        {...panHandlers}
        onLayout={onLayout}
        style={{ transform: [{ translateY: offset }] }}
      >
        <Text>Panel</Text>
      </Animated.View>
    </>
  );
}

it('el fondo se aclara a medida que baja el panel', async () => {
  await render(<Panel />);
  await fireEvent(screen.getByTestId('panel'), 'layout', { nativeEvent: { layout: { height: 400 } } });
  expect(screen.getByTestId('fondo')).toHaveStyle({ opacity: 1 });
  await holdDrag(screen.getByText('Panel'), 300);
  await screen.rerender(<Panel />);
  expect(screen.getByTestId('fondo')).toHaveStyle({ opacity: 0.25 });
});
