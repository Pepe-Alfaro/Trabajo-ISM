import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ToastProvider } from '@/core/components';
import { apiError, fakeApi } from '@/testing/fakeApi';

import { UserProfileScreen } from '../screens/UserProfileScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() };
const mockReload = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: { userId: 'u2' } }),
  useFocusEffect: (effect: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('@/core/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../CommunityContext', () => ({
  useCommunity: () => ({ reloadFriendRequests: mockReload }),
}));

const ben = { user_id: 'u2', username: 'ben', display_name: 'Benito', avatar_url: null };
const PROFILE = 'GET /users/u2/profile';
const WORKOUTS = 'GET /users/u2/workouts';
const profile = (changes = {}) => ({
  body: {
    user: ben,
    relation: 'friend',
    request_id: null,
    workouts_visible: true,
    workouts_this_week: 2,
    workouts_total: 12,
    best_lifts: [
      {
        exercise_id: 5,
        name: 'Press banca',
        muscle_group: { id: 1, name: 'Pecho' },
        weight_kg: 82.5,
        reps: 6,
      },
    ],
    ...changes,
  },
});
const workout = (id: string, name: string) => ({
  workout_id: id,
  user: ben,
  routine_name: name,
  finished_at: '2026-12-10T10:00:00Z',
  duration_seconds: 3600,
  completed_sets: 3,
  total_volume_kg: 2100,
  exercises: [],
});

const open = () =>
  render(
    <ToastProvider>
      <UserProfileScreen />
    </ToastProvider>,
  );
const press = async (name: string) =>
  userEvent.press(await screen.findByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => jest.restoreAllMocks());

it('enseña la semana, las mejores marcas y los entrenos', async () => {
  const api = fakeApi({
    [PROFILE]: profile(),
    [WORKOUTS]: ({ query }) => ({
      body: {
        items: query.offset === '0' ? [workout('w1', 'Empuje')] : [workout('w2', 'Tirón')],
        total: 2,
      },
    }),
  });
  await open();
  expect(await screen.findByText('Benito')).toBeOnTheScreen();
  expect(screen.getByLabelText('Esta semana: 2')).toBeOnTheScreen();
  expect(screen.getByLabelText('Entrenos: 12')).toBeOnTheScreen();
  expect(screen.getByText('82,5 kg × 6')).toBeOnTheScreen();
  await press('Cargar más');
  expect(await screen.findByText('Tirón')).toBeOnTheScreen();
  expect(screen.getByText('Empuje')).toBeOnTheScreen();
  expect(api.sent(WORKOUTS)[1].query).toMatchObject({ offset: '1' });
  expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
});

it('a un compañero de grupo se le puede pedir amistad', async () => {
  const api = fakeApi({
    [PROFILE]: profile({ relation: 'none' }),
    [WORKOUTS]: { body: { items: [], total: 0 } },
    'POST /friends/requests': { status: 201, body: { relation: 'sent', request_id: 'f1' } },
  });
  await open();
  await screen.findByRole('button', { name: 'Añadir amigo' });
  expect(screen.queryByRole('button', { name: 'Opciones' })).toBeNull();
  api.on(PROFILE, profile({ relation: 'sent', request_id: 'f1' }));
  await press('Añadir amigo');
  expect(await screen.findByRole('button', { name: 'Solicitud enviada' })).toBeDisabled();
  expect(api.sent('POST /friends/requests')[0].body).toEqual({ user_id: 'u2' });
  expect(mockReload).toHaveBeenCalled();
});

it('no enseña números de quien no comparte sus entrenos', async () => {
  fakeApi({
    [PROFILE]: profile({ workouts_visible: false, workouts_total: 0, best_lifts: [] }),
    [WORKOUTS]: { body: { items: [], total: 0 } },
  });
  await open();
  expect(await screen.findByText('No comparte sus entrenos')).toBeOnTheScreen();
  expect(screen.queryByLabelText(/Esta semana/)).toBeNull();
});

it('eliminar de amigos pide confirmación y vuelve atrás', async () => {
  const api = fakeApi({
    [PROFILE]: profile(),
    [WORKOUTS]: { body: { items: [], total: 0 } },
    'DELETE /friends/u2': { status: 204 },
  });
  await open();
  await press('Opciones');
  await press('Eliminar de amigos');
  await press('Eliminar');
  await waitFor(() => expect(mockNavigation.goBack).toHaveBeenCalled());
  expect(api.sent('DELETE /friends/u2')).toHaveLength(1);
});

it('avisa si el perfil ya no se puede ver', async () => {
  fakeApi({
    [PROFILE]: apiError(404, 'PROFILE_NOT_FOUND', 'No puedes ver este perfil'),
    [WORKOUTS]: apiError(404, 'PROFILE_NOT_FOUND', 'No puedes ver este perfil'),
  });
  await open();
  expect(await screen.findByText('No puedes ver este perfil')).toBeOnTheScreen();
});
