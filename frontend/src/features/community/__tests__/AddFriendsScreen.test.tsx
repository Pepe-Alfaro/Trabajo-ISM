import { act, render, screen, userEvent } from '@testing-library/react-native';

import { fakeApi } from '@/testing/fakeApi';

import { AddFriendsScreen } from '../screens/AddFriendsScreen';

const mockReload = jest.fn(async () => undefined);

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}) }));
jest.mock('../CommunityContext', () => ({
  useCommunity: () => ({
    friendRequests: { received: [], sent: [] },
    reloadFriendRequests: mockReload,
  }),
}));

const person = {
  user_id: 'u2',
  username: 'ben',
  display_name: null,
  avatar_url: null,
  relation: 'none',
  request_id: null,
};

let user: ReturnType<typeof userEvent.setup>;
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const search = (text: string) =>
  user.paste(screen.getByPlaceholderText('Busca por usuario o nombre'), text);

beforeEach(async () => {
  jest.useFakeTimers();
  user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await render(<AddFriendsScreen />);
});

afterEach(() => {
  jest.useRealTimers();
});

it('espera a que se deje de escribir y busca una sola vez', async () => {
  const api = fakeApi({ 'GET /friends/search': { body: [person] } });
  await search('b');
  await wait(100);
  await search('ben ');
  await wait(300);
  expect(api.requests.map((request) => request.query)).toEqual([{ q: 'ben' }]);
  expect(screen.getByText('@ben')).toBeOnTheScreen();
});

it('envía la solicitud y permite cancelarla', async () => {
  const api = fakeApi({
    'GET /friends/search': { body: [person] },
    'POST /friends/requests': { status: 201, body: { relation: 'sent', request_id: 'f1' } },
    'DELETE /friends/requests/f1': { status: 204 },
  });
  await search('ben');
  await wait(300);
  await user.press(screen.getByText('Añadir'));
  expect(api.sent('POST /friends/requests')[0].body).toEqual({ user_id: 'u2' });
  await user.press(screen.getByText('Enviada'));
  expect(api.sent('DELETE /friends/requests/f1')).toHaveLength(1);
  expect(screen.getByText('Añadir')).toBeOnTheScreen();
  expect(mockReload).toHaveBeenCalledTimes(2);
});

it('distingue no encontrar a nadie de un fallo de conexión', async () => {
  const api = fakeApi({ 'GET /friends/search': 'offline' });
  await search('ben');
  await wait(300);
  expect(screen.getByText('No se ha podido cargar.')).toBeOnTheScreen();
  api.on('GET /friends/search', { body: [] });
  await user.press(screen.getByText('Reintentar'));
  await wait(300);
  expect(screen.getByText('No hay nadie con ese nombre.')).toBeOnTheScreen();
});
