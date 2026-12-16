import { API_BASE_URL } from '@/core/api';

export type FakeRequest = {
  route: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: unknown;
};

type FakeReply = { status?: number; body?: unknown } | 'offline';
type FakeHandler = FakeReply | ((request: FakeRequest) => FakeReply | Promise<FakeReply>);

export function apiError(status: number, code: string, message = code): FakeReply {
  return { status, body: { error: { code, message, field: null } } };
}

export function fakeApi(initial: Record<string, FakeHandler> = {}) {
  const routes = new Map(Object.entries(initial));
  const requests: FakeRequest[] = [];

  globalThis.fetch = jest.fn(async (input: string, init: RequestInit = {}) => {
    const [path, search = ''] = input.replace(API_BASE_URL, '').split('?');
    const raw = init.body;
    const isJson = typeof raw === 'string' && /^[[{]/.test(raw);
    const request: FakeRequest = {
      route: `${init.method ?? 'GET'} ${path}`,
      query: Object.fromEntries(new URLSearchParams(search)),
      headers: init.headers as Record<string, string>,
      body: isJson ? JSON.parse(raw) : raw,
    };
    requests.push(request);

    const handler = routes.get(request.route);
    if (handler === undefined) throw new Error(`Ruta sin simular: ${request.route}`);
    const reply = typeof handler === 'function' ? await handler(request) : handler;
    if (reply === 'offline') throw new TypeError('Network request failed');

    const { status = 200, body = null } = reply;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => 'application/json' },
      json: async () => body,
      text: async () => JSON.stringify(body),
    };
  }) as unknown as typeof fetch;

  return {
    requests,
    on: (route: string, handler: FakeHandler) => void routes.set(route, handler),
    sent: (route: string) => requests.filter((request) => request.route === route),
  };
}
