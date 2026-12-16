import { act, fireEvent, type screen } from '@testing-library/react-native';

type Element = ReturnType<typeof screen.getByText>;

function touch(y: number, previousY: number, time: number) {
  return {
    persist: () => undefined,
    nativeEvent: { touches: [{}], changedTouches: [{}], pageX: 0, pageY: y },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: time,
      touchBank: [
        {
          touchActive: true,
          startPageX: 0,
          startPageY: 0,
          startTimeStamp: 1,
          currentPageX: 0,
          currentPageY: y,
          currentTimeStamp: time,
          previousPageX: 0,
          previousPageY: previousY,
          previousTimeStamp: time - 100,
        },
      ],
    },
  };
}

export async function holdDrag(element: Element, distance: number): Promise<void> {
  await fireEvent(element, 'responderGrant', touch(0, 0, 100));
  await fireEvent(element, 'responderMove', touch(distance, 0, 2100));
}

export async function dragDown(element: Element, distance: number): Promise<void> {
  await holdDrag(element, distance);
  await fireEvent(element, 'responderRelease', touch(distance, distance, 2200));
  await act(async () => void jest.advanceTimersByTime(1000));
}
