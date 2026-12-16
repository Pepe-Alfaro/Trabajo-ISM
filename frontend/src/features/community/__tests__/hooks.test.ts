import { act, renderHook } from '@testing-library/react-native';

import { useWorkoutStore } from '@/features/workout/store';
import { apiError, fakeApi } from '@/testing/fakeApi';
import { startResponse } from '@/testing/workouts';

import { useSharedSession } from '../hooks/useSharedSession';
import { useVisibilityHeartbeat } from '../hooks/useVisibilityHeartbeat';
import { useWorkoutInvites } from '../hooks/useWorkoutInvites';

const mockToast = jest.fn();

jest.mock('../location', () => ({
  getCurrentLocationCoords: jest.fn(async () => ({ lat: 37.88, lon: -4.77 })),
}));
jest.mock('@/core/components', () => ({
  ...jest.requireActual('@/core/components'),
  useToast: () => ({ showToast: mockToast }),
}));

const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

const invite = (status = 'pending', id = 'i1') => ({
  id,
  from: { user_id: 'u1', username: 'ana' },
  to: { user_id: 'u2', username: 'ben' },
  routine_name: 'Empuje',
  exercise_count: 1,
  muscle_groups: ['Pecho'],
  status,
  created_at: '2026-12-16T10:00:00Z',
});

const session = (partnerStatus = 'training') => ({
  id: 's1',
  partner: { user_id: 'u2', username: 'ben' },
  started_at: '2026-12-16T10:00:00Z',
  partner_status: partnerStatus,
  partner_progress: null,
});

beforeEach(() => {
  jest.useFakeTimers();
  useWorkoutStore.setState(useWorkoutStore.getInitialState(), true);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useVisibilityHeartbeat', () => {
  it('envía la posición cada 30 segundos y avisa al perder la visibilidad', async () => {
    const onLostVisibility = jest.fn();
    const api = fakeApi({ 'PUT /social/visibility': {} });
    const { unmount } = await renderHook(() =>
      useVisibilityHeartbeat({ active: true, muscleGroupId: 6, onLostVisibility }),
    );
    await wait(30_000);
    expect(api.requests[0].body).toEqual({ lat: 37.88, lon: -4.77, muscle_group_id: 6 });

    api.on('PUT /social/visibility', 'offline');
    await wait(30_000);
    expect(onLostVisibility).not.toHaveBeenCalled();

    api.on('PUT /social/visibility', apiError(404, 'NOT_VISIBLE'));
    await wait(30_000);
    expect(onLostVisibility).toHaveBeenCalledTimes(1);

    await unmount();
    await wait(60_000);
    expect(api.requests).toHaveLength(3);
  });

  it('no envía nada si no estás visible', async () => {
    const api = fakeApi();
    await renderHook(() => useVisibilityHeartbeat({ active: false, muscleGroupId: null }));
    await wait(60_000);
    expect(api.requests).toHaveLength(0);
  });
});

describe('useWorkoutInvites', () => {
  const onSessionStarted = jest.fn();
  const renderInvites = async () => {
    const hook = await renderHook(() => useWorkoutInvites({ onSessionStarted }));
    await wait(0);
    return hook.result;
  };
  const lists = (received: unknown[], sent: unknown[]) => (request: { query: Record<string, string> }) => ({
    body: request.query.box === 'sent' ? sent : received,
  });

  it('al aceptar carga el entreno compartido', async () => {
    const api = fakeApi({
      'GET /social/invites': lists([invite()], []),
      'POST /social/invites/i1/accept': {
        body: {
          workout: startResponse({ id: 'w9' }),
          shared_session_id: 's1',
          partner: { user_id: 'u1', username: 'ana' },
        },
      },
    });
    const result = await renderInvites();
    expect(result.current.incomingInvite?.id).toBe('i1');
    await act(() => result.current.acceptIncoming(true));
    expect(api.sent('POST /social/invites/i1/accept')[0].body).toEqual({ discard_active: true });
    expect(useWorkoutStore.getState()).toMatchObject({
      workoutId: 'w9',
      sharedPartner: { userId: 'u1', username: 'ana' },
    });
    expect(onSessionStarted).toHaveBeenCalledWith('s1');
    expect(result.current.incomingInvite).toBeNull();
  });

  it('si hay un entreno en curso deja la invitación para reintentar', async () => {
    fakeApi({
      'GET /social/invites': lists([invite()], []),
      'POST /social/invites/i1/accept': apiError(409, 'ACTIVE_WORKOUT_EXISTS'),
    });
    const result = await renderInvites();
    await act(() => result.current.acceptIncoming(false));
    expect(result.current.incomingInvite?.id).toBe('i1');
    expect(result.current.busy).toBeNull();
  });

  it('posponer oculta esa invitación pero no las nuevas', async () => {
    const api = fakeApi({ 'GET /social/invites': lists([invite()], []) });
    const result = await renderInvites();
    await act(async () => result.current.postponeIncoming());
    expect(result.current.incomingInvite).toBeNull();
    api.on('GET /social/invites', lists([invite(), invite('pending', 'i2')], []));
    await wait(8_000);
    expect(result.current.incomingInvite?.id).toBe('i2');
  });

  it.each([
    ['accepted', null],
    ['rejected', '@ben no puede entrenar ahora'],
    ['cancelled', 'La invitación a @ben ha caducado'],
  ])('sigue la invitación enviada hasta que pasa a %s', async (status, message) => {
    useWorkoutStore.setState({ workoutId: 'w1' });
    const api = fakeApi({ 'GET /social/invites': lists([], [invite()]) });
    const result = await renderInvites();
    expect(result.current.sentInvite?.id).toBe('i1');
    api.on('GET /social/invites', lists([], [invite(status)]));
    await wait(4_000);
    expect(result.current.sentInvite).toBeNull();
    if (message) expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ message }));
    else expect(onSessionStarted).toHaveBeenCalledWith(null);
  });
});

describe('useSharedSession', () => {
  it('no consulta nada sin entreno', async () => {
    const api = fakeApi();
    const { result } = await renderHook(() => useSharedSession());
    await wait(20_000);
    expect(api.requests).toHaveLength(0);
    expect(result.current.session).toBeNull();
  });

  it('comparte el progreso mientras el compañero entrena', async () => {
    const api = fakeApi({ 'POST /workouts': { status: 201, body: startResponse() } });
    await useWorkoutStore.getState().startWorkout('r1');
    api.on('GET /social/session', { body: { session: session() } });
    api.on('PUT /social/session/progress', { status: 204 });
    const { result } = await renderHook(() => useSharedSession());
    await wait(0);
    expect(useWorkoutStore.getState().sharedPartner).toEqual({ userId: 'u2', username: 'ben' });
    expect(api.sent('PUT /social/session/progress')).toHaveLength(1);

    const exercise = useWorkoutStore.getState().exercises[0];
    await act(async () => {
      useWorkoutStore.getState().updateSet(exercise.localId, exercise.sets[0].localId, { weightKg: 80 });
      useWorkoutStore.getState().toggleSetCompleted(exercise.localId, exercise.sets[0].localId);
    });
    await wait(1_500);
    const updates = api.sent('PUT /social/session/progress');
    expect(updates).toHaveLength(2);
    expect(updates[1].body).toMatchObject({
      current_exercise: 'Press banca',
      completed_sets: 1,
      total_sets: 3,
      resting_until: expect.any(String),
    });

    api.on('GET /social/session', { body: { session: session('finished') } });
    await wait(8_000);
    const sent = api.sent('PUT /social/session/progress').length;
    await wait(40_000);
    expect(result.current.session?.partner_status).toBe('finished');
    expect(api.sent('PUT /social/session/progress')).toHaveLength(sent);
  });

  it('al salir quita al compañero', async () => {
    useWorkoutStore.setState({ workoutId: 'w1' });
    const api = fakeApi({
      'GET /social/session': { body: { session: session('finished') } },
      'POST /social/session/leave': { status: 204 },
    });
    const { result } = await renderHook(() => useSharedSession());
    await wait(0);
    expect(result.current.session?.id).toBe('s1');
    await act(() => result.current.leave());
    expect(api.sent('POST /social/session/leave')).toHaveLength(1);
    expect(result.current.session).toBeNull();
    expect(useWorkoutStore.getState().sharedPartner).toBeNull();
  });
});
