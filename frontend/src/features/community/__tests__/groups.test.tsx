import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ToastProvider } from '@/core/components';
import { apiError, fakeApi } from '@/testing/fakeApi';

import { CommunityScreen } from '../screens/CommunityScreen';
import { GroupDetailScreen } from '../screens/GroupDetailScreen';
import { GroupEditorScreen } from '../screens/GroupEditorScreen';

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), replace: jest.fn() };
const mockCommunity = {
  isVisible: false,
  friendRequests: { received: [], sent: [] },
  groupInvites: [] as unknown[],
  reloadFriendRequests: jest.fn(async () => undefined),
  reloadGroupInvites: jest.fn(async () => undefined),
  groups: [] as unknown[],
  groupsError: false,
  reloadGroups: jest.fn(async () => undefined),
};
let mockParams: unknown;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: mockParams }),
  useFocusEffect: (effect: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('@/core/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../CommunityContext', () => ({
  useCommunity: () => mockCommunity,
  useOptionalCommunity: () => null,
}));
jest.mock('../components/TrainTogether', () => ({ PendingInviteCard: () => null }));

const person = (id: string, username: string) => ({
  user_id: id,
  username,
  display_name: null,
  avatar_url: null,
});
const ana = person('u1', 'ana');
const ben = person('u2', 'ben');
const detail = (role: 'admin' | 'member') => ({
  id: 'g1',
  name: 'Los de las 8',
  member_count: 2,
  my_role: role,
  created_at: '2026-12-01T10:00:00Z',
  members: [
    { user: ana, role, joined_at: '2026-12-01T10:00:00Z' },
    { user: ben, role: 'member', joined_at: '2026-12-01T10:00:00Z' },
  ],
});
const workout = {
  workout_id: 'w1',
  user: ben,
  routine_name: 'Espalda',
  finished_at: '2026-12-10T10:00:00Z',
  duration_seconds: 3600,
  completed_sets: 3,
  total_volume_kg: 2100,
  exercises: [
    {
      id: 5,
      name: 'Remo con barra',
      muscle_group: { id: 2, name: 'Espalda' },
      completed_sets: 3,
      total_volume_kg: 2100,
      max_weight_kg: 70,
    },
  ],
};
const ranking = (count: number, hasPrevious: boolean) => ({
  week_start: '2026-12-14',
  week_end: '2026-12-20',
  has_previous: hasPrevious,
  items: [ben, ana].map((user) => ({
    rank: 1,
    user,
    workouts_count: count,
    total_volume_kg: 0,
    total_duration_seconds: 0,
  })),
});

const message = (id: number, user: typeof ana, text: string) => ({
  id,
  client_id: `c${id}`,
  user,
  text,
  created_at: new Date(Date.now() - 60_000 + id).toISOString(),
});
const page = (...items: ReturnType<typeof message>[]) => ({
  body: { items, has_more: false, last_read_id: 0 },
});

const press = (name: string | RegExp) => userEvent.press(screen.getByRole('button', { name }));
const open = (element: React.JSX.Element) => render(<ToastProvider>{element}</ToastProvider>);

function groupApi(role: 'admin' | 'member' = 'admin') {
  mockParams = { groupId: 'g1' };
  return fakeApi({
    'GET /social/groups/g1': { body: detail(role) },
    'GET /social/groups/g1/feed': { body: { items: [workout], total: 1 } },
    'GET /social/groups/g1/ranking': ({ query }) => ({
      body: query.week_offset === '0' ? ranking(2, true) : ranking(5, false),
    }),
    'GET /social/groups/g1/candidates': {
      body: [
        { ...person('u3', 'cris'), invited: false },
        { ...person('u4', 'dani'), invited: true },
      ],
    },
    'POST /social/groups/g1/invites': { status: 204 },
    'GET /social/groups/g1/messages': { body: { items: [], has_more: false, last_read_id: 0 } },
    'PUT /social/groups/g1/messages/read': { status: 204 },
  });
}

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  mockCommunity.groupInvites = [];
  mockCommunity.groups = [];
});
afterEach(() => jest.restoreAllMocks());

describe('crear un grupo', () => {
  it('lo crea con los amigos marcados y lo abre', async () => {
    mockParams = undefined;
    const api = fakeApi({
      'GET /friends': { body: [ben, person('u3', 'cris')] },
      'POST /social/groups': { status: 201, body: detail('admin') },
    });
    await open(<GroupEditorScreen />);
    await press('Crear grupo');
    expect(screen.getByText('Escribe un nombre de al menos 2 letras')).toBeOnTheScreen();
    expect(api.sent('POST /social/groups')).toHaveLength(0);

    await userEvent.type(screen.getByPlaceholderText('Ej. Los de las 8'), ' Los de las 8 ');
    await userEvent.press(screen.getByRole('checkbox', { name: '@cris' }));
    await press('Crear grupo');
    expect(screen.getByText(/El grupo verá los entrenos/)).toBeOnTheScreen();
    expect(api.sent('POST /social/groups')).toHaveLength(0);
    await press('Crear');
    expect(api.sent('POST /social/groups')[0].body).toEqual({
      name: 'Los de las 8',
      friend_ids: ['u3'],
    });
    expect(mockNavigation.replace).toHaveBeenCalledWith('GroupDetail', { groupId: 'g1' });
  });

  it('cambia el nombre de uno que ya existe', async () => {
    mockParams = { groupId: 'g1', name: 'Viejo' };
    const api = fakeApi({ 'PATCH /social/groups/g1': { body: detail('admin') } });
    await open(<GroupEditorScreen />);
    await userEvent.type(screen.getByDisplayValue('Viejo'), ' club');
    await press('Guardar');
    expect(api.sent('PATCH /social/groups/g1')[0].body).toEqual({ name: 'Viejo club' });
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });
});

describe('invitaciones en Comunidad', () => {
  const invite = {
    id: 'i1',
    group_id: 'g1',
    group_name: 'Los de las 8',
    member_count: 3,
    sender: ben,
    created_at: '2026-12-10T10:00:00Z',
  };

  it('avisa de lo que se comparte antes de unirte', async () => {
    mockCommunity.groupInvites = [invite];
    const api = fakeApi({
      'GET /friends': { body: [] },
      'POST /social/groups/invites/i1/accept': { body: detail('member') },
    });
    const view = await open(<CommunityScreen />);
    expect(await screen.findByText('De @ben · 3 miembros')).toBeOnTheScreen();
    await press('Unirme');
    expect(await screen.findByText(/verá los entrenos que termines/)).toBeOnTheScreen();
    expect(api.sent('POST /social/groups/invites/i1/accept')).toHaveLength(0);
    const buttons = screen.getAllByRole('button', { name: 'Unirme' });
    await userEvent.press(buttons[buttons.length - 1]);
    expect(api.sent('POST /social/groups/invites/i1/accept')).toHaveLength(1);
    expect(mockNavigation.navigate).toHaveBeenCalledWith('GroupDetail', { groupId: 'g1' });
    await view.unmount();
  });

  it('se puede rechazar', async () => {
    mockCommunity.groupInvites = [invite];
    const api = fakeApi({
      'GET /friends': { body: [] },
      'POST /social/groups/invites/i1/reject': { status: 204 },
    });
    const view = await open(<CommunityScreen />);
    await press('Rechazar Los de las 8');
    expect(api.sent('POST /social/groups/invites/i1/reject')).toHaveLength(1);
    expect(mockCommunity.reloadGroupInvites).toHaveBeenCalled();
    await view.unmount();
  });
});

describe('dentro del grupo', () => {
  it('enseña ejercicios, series y kilos', async () => {
    groupApi();
    await open(<GroupDetailScreen />);
    await userEvent.press(await screen.findByText('Entrenos'));
    expect(screen.getByText('Remo con barra')).toBeOnTheScreen();
    expect(screen.getByText(/3 series · máx 70 kg/)).toBeOnTheScreen();
  });

  it('cambia de semana y no pasa de la primera', async () => {
    const api = groupApi();
    await open(<GroupDetailScreen />);
    await userEvent.press(await screen.findByText('Ranking'));
    expect(screen.getByText('Esta semana')).toBeOnTheScreen();
    await press('Semana anterior');
    expect(await screen.findByText('Semana pasada')).toBeOnTheScreen();
    expect(screen.getAllByText('5')).toHaveLength(2);
    await press('Semana anterior');
    expect(api.sent('GET /social/groups/g1/ranking').map((r) => r.query.week_offset)).toEqual([
      '0',
      '-1',
    ]);
  });

  it('invita solo a amigos que no estén ya invitados', async () => {
    const api = groupApi('member');
    await open(<GroupDetailScreen />);
    await userEvent.press(await screen.findByText('Miembros · 2'));
    expect(screen.queryByText('Expulsar')).toBeNull();
    await press('Invitar amigos');
    expect(await screen.findByRole('checkbox', { name: '@dani' })).toBeDisabled();
    await userEvent.press(screen.getByRole('checkbox', { name: '@cris' }));
    await press('Invitar');
    expect(api.sent('POST /social/groups/g1/invites')[0].body).toEqual({ friend_ids: ['u3'] });
  });

  it('quien administra puede expulsar después de confirmarlo', async () => {
    const api = groupApi();
    api.on('DELETE /social/groups/g1/members/u2', { status: 204 });
    await open(<GroupDetailScreen />);
    await userEvent.press(await screen.findByText('Miembros · 2'));
    await press('Expulsar');
    expect(api.sent('DELETE /social/groups/g1/members/u2')).toHaveLength(0);
    const buttons = await screen.findAllByRole('button', { name: 'Expulsar' });
    await userEvent.press(buttons[buttons.length - 1]);
    expect(api.sent('DELETE /social/groups/g1/members/u2')).toHaveLength(1);
  });

  it('si te han expulsado deja de enseñar el grupo', async () => {
    const api = groupApi();
    api.on('GET /social/groups/g1', apiError(404, 'GROUP_NOT_FOUND', 'Grupo no encontrado'));
    await open(<GroupDetailScreen />);
    expect(await screen.findByText('Grupo no encontrado')).toBeOnTheScreen();
  });
});

describe('chat del grupo', () => {
  const MESSAGES = 'GET /social/groups/g1/messages';

  it('es lo primero que se ve y marca los mensajes como leídos', async () => {
    const api = groupApi();
    api.on(MESSAGES, page(message(8, ben, 'a las 8'), message(7, ben, 'mañana pierna?')));
    await open(<GroupDetailScreen />);
    await userEvent.type(await screen.findByLabelText('Mensaje'), 'a medias');
    await userEvent.press(screen.getByText('Ranking'));
    await press('Abrir chat');
    expect(screen.getByLabelText('Mensaje')).toHaveDisplayValue('a medias');
    expect(screen.getByText('mañana pierna?')).toBeOnTheScreen();
    expect(screen.getAllByText('@ben')).toHaveLength(1);
    expect(screen.getAllByText('Hoy')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Abrir chat/ })).toBeNull();
    await waitFor(() =>
      expect(api.sent('PUT /social/groups/g1/messages/read')[0].body).toEqual({ message_id: 8 }),
    );
  });

  it('la burbuja avisa de lo nuevo y vuelve al chat', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const api = groupApi();
    api.on(MESSAGES, page(message(7, ben, 'uno')));
    const view = await open(<GroupDetailScreen />);
    await act(() => jest.advanceTimersByTimeAsync(100));
    await user.press(screen.getByText('Ranking'));
    expect(screen.getByRole('button', { name: 'Abrir chat' })).toBeOnTheScreen();
    api.on(MESSAGES, page(message(9, ana, 'mío'), message(8, ben, 'dos'), message(7, ben, 'uno')));
    await act(() => jest.advanceTimersByTimeAsync(3_100));
    expect(api.sent('PUT /social/groups/g1/messages/read')).toHaveLength(1);
    await user.press(screen.getByRole('button', { name: 'Abrir chat, 1 mensaje nuevo' }));
    expect(screen.getByText('dos')).toBeOnTheScreen();
    expect(api.sent('PUT /social/groups/g1/messages/read')).toHaveLength(2);
    await view.unmount();
    jest.useRealTimers();
  });

  it('si falla el envío se puede reintentar sin duplicar el mensaje', async () => {
    const api = groupApi();
    const POST = 'POST /social/groups/g1/messages';
    api.on(POST, 'offline');
    await open(<GroupDetailScreen />);
    await userEvent.type(await screen.findByLabelText('Mensaje'), ' voy ');
    await press('Enviar');
    expect(screen.getByLabelText('Mensaje')).toHaveDisplayValue('');
    expect(await screen.findByText('No enviado · Reintentar')).toBeOnTheScreen();

    api.on(POST, ({ body }) => {
      const sent = { ...message(9, ana, 'voy'), client_id: (body as { client_id: string }).client_id };
      api.on(MESSAGES, page(sent));
      return { status: 201, body: sent };
    });
    await press('Reintentar');
    await waitFor(() => expect(screen.queryByText('No enviado · Reintentar')).toBeNull());
    expect(screen.getAllByText('voy')).toHaveLength(1);
    const [first, second] = api.sent(POST).map((request) => request.body);
    expect(first).toEqual(second);
    expect(first).toMatchObject({ text: 'voy' });
  });

  it('un miembro solo puede borrar sus mensajes', async () => {
    const api = groupApi('member');
    api.on(MESSAGES, page(message(8, ana, 'mío'), message(7, ben, 'suyo')));
    api.on('DELETE /social/groups/g1/messages/8', () => {
      api.on(MESSAGES, page(message(7, ben, 'suyo')));
      return { status: 204 };
    });
    await open(<GroupDetailScreen />);
    await userEvent.longPress(await screen.findByText('suyo'));
    expect(await screen.findByRole('button', { name: 'Copiar' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Borrar' })).toBeNull();
    await press('Cerrar');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Copiar' })).toBeNull());

    await userEvent.longPress(screen.getByText('mío'));
    await userEvent.press(await screen.findByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(screen.queryByText('mío')).toBeNull());
    expect(api.sent('DELETE /social/groups/g1/messages/8')).toHaveLength(1);
  });

  it('en Comunidad se ve el último mensaje y lo que falta por leer', async () => {
    mockCommunity.groups = [
      {
        id: 'g1',
        name: 'Los de las 8',
        member_count: 2,
        my_role: 'admin',
        unread_count: 3,
        last_message: { user: { ...ben, display_name: 'Aleksandra Wiśniewska-Kowalczyk' }, text: 'mañana\npierna?', created_at: new Date().toISOString() },
      },
    ];
    fakeApi({ 'GET /friends': { body: [] } });
    const view = await open(<CommunityScreen />);
    expect(screen.getByText('Aleksandra: mañana pierna?')).toBeOnTheScreen();
    expect(screen.getByText('3')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Los de las 8, 3 mensajes nuevos/ })).toBeOnTheScreen();
    await view.unmount();
  });
});

it('desde el grupo se abre el perfil de los demás, pero no el propio', async () => {
  groupApi();
  await open(<GroupDetailScreen />);
  await userEvent.press(await screen.findByText(/^Miembros/));
  expect(screen.queryByRole('button', { name: 'Ver perfil de ana' })).toBeNull();
  await press('Ver perfil de ben');
  expect(mockNavigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u2' });
});
