import { act, renderHook } from '@testing-library/react-native';

import { fakeApi } from '@/testing/fakeApi';

import { useGroupChat } from '../hooks/useGroupChat';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));

const ben = { user_id: 'u2', username: 'ben', display_name: null, avatar_url: null };
const message = (id: number) => ({
  id,
  client_id: `c${id}`,
  user: ben,
  text: `${id}`,
  created_at: '2026-12-16T10:00:00Z',
});
const range = (newest: number, oldest: number) =>
  Array.from({ length: newest - oldest + 1 }, (_, index) => message(newest - index));
const page = (newest: number, oldest: number, lastRead = 0) => ({
  body: { items: range(newest, oldest), has_more: oldest > 1, last_read_id: lastRead },
});
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

function chatApi(groupId: string) {
  const base = `/social/groups/${groupId}/messages`;
  const api = fakeApi({ [`GET ${base}`]: page(2, 1), [`PUT ${base}/read`]: { status: 204 } });
  const open = (reading = true) =>
    renderHook(
      (props: { reading: boolean }) =>
        useGroupChat({ groupId, userId: 'u1', onUnavailable: jest.fn(), ...props }),
      { initialProps: { reading } },
    );
  return { api, open, list: `GET ${base}`, post: `POST ${base}`, read: `PUT ${base}/read` };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('no deja un hueco cuando llegan muchos mensajes a la vez', async () => {
  const { api, open, list, post } = chatApi('hueco');
  api.on(list, page(30, 1));
  api.on(post, { status: 201, body: message(71) });
  const { result } = await open();
  await wait(10);
  expect(result.current.messages).toHaveLength(30);
  api.on(list, page(71, 42));
  await act(async () => result.current.send('voy'));
  await wait(3_100);
  expect(result.current.messages?.map((item) => item.id)).toEqual(
    range(71, 42).map((item) => item.id),
  );
  expect(result.current.hasMore).toBe(true);
});

it('envía los mensajes de uno en uno y en orden', async () => {
  const { api, open, post } = chatApi('orden');
  api.on(post, { status: 201, body: message(3) });
  const { result } = await open();
  await wait(10);
  await act(async () => {
    result.current.send('¿Quedamos?');
    result.current.send('a las 8');
  });
  await wait(50);
  expect(api.sent(post).map(({ body }) => (body as { text: string }).text)).toEqual([
    '¿Quedamos?',
    'a las 8',
  ]);
});

it('un mensaje fallido sigue ahí al volver al grupo', async () => {
  const { api, open, post } = chatApi('fallido');
  api.on(post, 'offline');
  const first = await open();
  await wait(10);
  await act(async () => first.result.current.send('voy'));
  await first.unmount();
  await wait(100);
  const { result } = await open();
  await wait(10);
  expect(result.current.pending).toMatchObject([{ text: 'voy', status: 'failed' }]);
});

it('reintenta marcar como leído', async () => {
  const { api, open, read } = chatApi('leido');
  api.on(read, 'offline');
  await open();
  await wait(100);
  expect(api.sent(read)).toHaveLength(1);
  api.on(read, { status: 204 });
  await wait(3_100);
  expect(api.sent(read)).toHaveLength(2);
  await wait(3_100);
  expect(api.sent(read)).toHaveLength(2);
});

it('no cuenta como nuevo lo que ya se había leído', async () => {
  const { api, open, list } = chatApi('nuevos');
  api.on(list, page(5, 1, 4));
  const { result } = await open(false);
  await wait(10);
  expect(result.current.unread).toBe(1);
});
