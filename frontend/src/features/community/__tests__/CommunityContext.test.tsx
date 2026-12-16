import { act, renderHook, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { useWorkoutStore } from '@/features/workout/store';
import { apiError, fakeApi } from '@/testing/fakeApi';
import { startResponse } from '@/testing/workouts';

import { CommunityProvider, useCommunity } from '../CommunityContext';
import { requestLocationPermission } from '../location';

jest.mock('../location', () => ({
  isLocationError: () => false,
  requestLocationPermission: jest.fn(),
  getCurrentLocationCoords: jest.fn(async () => ({ lat: 37.88, lon: -4.77 })),
}));

const candidate = {
  user_id: 'u2',
  username: 'ben',
  display_name: null,
  sessions_together: 0,
  last_trained_at: null,
};

async function renderCommunity() {
  const api = fakeApi({
    'GET /social/visibility': { body: { visible: false } },
    'GET /social/invites': { body: [] },
    'GET /social/session': { body: { session: null } },
    'GET /friends/requests': { body: { received: [], sent: [] } },
    'GET /social/groups/invites': { body: [] },
    'GET /social/groups': { body: [] },
  });
  const { result } = await renderHook(() => useCommunity(), { wrapper: CommunityProvider });
  await waitFor(() => expect(api.sent('GET /friends/requests')).toHaveLength(1));
  return { api, result };
}

beforeEach(() => {
  useWorkoutStore.setState(useWorkoutStore.getInitialState(), true);
  jest.mocked(requestLocationPermission).mockResolvedValue(true);
});

it('solo te hace visible después de confirmarlo', async () => {
  const { api, result } = await renderCommunity();
  api.on('POST /social/visibility', { body: { visible: true } });
  await act(() => result.current.toggleVisibility());
  expect(api.sent('POST /social/visibility')).toHaveLength(0);
  await userEvent.press(screen.getByRole('button', { name: 'Hacerme visible' }));
  expect(api.sent('POST /social/visibility')[0].body).toEqual({
    lat: 37.88,
    lon: -4.77,
    muscle_group_id: null,
  });
  expect(result.current.isVisible).toBe(true);

  api.on('DELETE /social/visibility', { status: 204 });
  await act(() => result.current.toggleVisibility());
  expect(api.sent('DELETE /social/visibility')).toHaveLength(1);
  expect(result.current.isVisible).toBe(false);
});

it('sin permiso abre los ajustes y no comparte la ubicación', async () => {
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  jest.mocked(requestLocationPermission).mockResolvedValue(false);
  const { api, result } = await renderCommunity();
  await act(() => result.current.toggleVisibility());
  expect(openSettings).toHaveBeenCalled();
  expect(api.sent('POST /social/visibility')).toHaveLength(0);
  expect(result.current.isVisible).toBe(false);
});

it('entrenar juntos empieza la rutina antes de invitar', async () => {
  const { api, result } = await renderCommunity();
  api.on('POST /workouts', { status: 201, body: startResponse() });
  api.on('POST /social/invites', { status: 201, body: { id: 'i1', status: 'pending' } });
  await act(async () => {
    await expect(result.current.trainTogether(candidate, 'r1')).resolves.toBe(true);
  });
  expect(api.sent('POST /workouts')[0].body).toEqual({ routine_id: 'r1' });
  expect(api.sent('POST /social/invites')[0].body).toEqual({ receiver_id: 'u2' });
  expect(result.current.sentInvite?.id).toBe('i1');
});

it('no invita si el entreno no ha podido empezar', async () => {
  const { api, result } = await renderCommunity();
  api.on('POST /workouts', apiError(404, 'ROUTINE_NOT_FOUND'));
  await act(async () => {
    await expect(result.current.trainTogether(candidate, 'r1')).resolves.toBe(false);
  });
  expect(api.sent('POST /social/invites')).toHaveLength(0);
});
