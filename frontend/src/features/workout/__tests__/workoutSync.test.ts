import NetInfo from '@react-native-community/netinfo';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { fakeApi } from '@/testing/fakeApi';

import { useWorkoutStore } from '../store';
import { useWorkoutRecovery } from '../workoutSync';

it('envía el entreno pendiente en cuanto vuelve la conexión', async () => {
  const listen = jest.spyOn(NetInfo, 'addEventListener').mockReturnValue(() => undefined);
  const api = fakeApi({
    'GET /workouts/active': 'offline',
    'POST /workouts/w1/finish': 'offline',
  });
  await useWorkoutStore.persist.rehydrate();
  useWorkoutStore.setState({
    pendingFinish: { workoutId: 'w1', payload: { finished_at: '', exercises: [] } },
  });
  await renderHook(() => useWorkoutRecovery());
  await waitFor(() => expect(api.sent('GET /workouts/active')).toHaveLength(1));
  expect(useWorkoutStore.getState().pendingFinish).not.toBeNull();

  const notify = listen.mock.calls[0][0] as (state: unknown) => void;
  await act(async () => notify({ isConnected: false }));
  expect(api.sent('POST /workouts/w1/finish')).toHaveLength(1);

  api.on('POST /workouts/w1/finish', { body: { id: 'w1' } });
  await act(async () => notify({ isConnected: true, isInternetReachable: true }));
  await waitFor(() => expect(useWorkoutStore.getState().pendingFinish).toBeNull());
  expect(api.sent('POST /workouts/w1/finish')).toHaveLength(2);
});
