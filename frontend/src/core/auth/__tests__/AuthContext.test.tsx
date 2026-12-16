import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { apiClient } from '@/core/api';
import { apiError, fakeApi } from '@/testing/fakeApi';

import { AuthProvider, useAuth } from '..';
import {
  clearStoredSession,
  getStoredTokens,
  saveStoredTokens,
  saveStoredUser,
} from '../tokenStorage';

const user = { id: 'u1', username: 'jorge_m', email: 'jorge@uco.es', display_name: null };
const session = { access_token: 'a1', refresh_token: 'r1', token_type: 'bearer', user };
const renewed = { ...session, access_token: 'a2', refresh_token: 'r2' };

async function renderAuth() {
  return renderHook(() => useAuth(), { wrapper: AuthProvider });
}

beforeEach(() => clearStoredSession());

it('arranca como anónimo si no hay sesión guardada', async () => {
  const api = fakeApi();
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('anonymous'));
  expect(api.requests).toHaveLength(0);
});

it('recupera la sesión guardada y rota los tokens', async () => {
  await saveStoredTokens('a1', 'r1');
  const api = fakeApi({ 'POST /auth/refresh': { body: renewed } });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('authenticated'));
  expect(result.current.user).toEqual(user);
  expect(api.requests[0].body).toEqual({ refresh_token: 'r1' });
  await expect(getStoredTokens()).resolves.toEqual({ accessToken: 'a2', refreshToken: 'r2' });
});

it('cierra la sesión si el servidor rechaza el token guardado', async () => {
  await saveStoredTokens('a1', 'r1');
  fakeApi({ 'POST /auth/refresh': apiError(401, 'INVALID_REFRESH') });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('anonymous'));
  await expect(getStoredTokens()).resolves.toEqual({ accessToken: null, refreshToken: null });
});

it.each<[string, 'offline' | ReturnType<typeof apiError>]>([
  ['no hay conexión', 'offline'],
  ['el servidor falla', apiError(503, 'UNAVAILABLE')],
])('mantiene la sesión al abrir la app si %s', async (_, reply) => {
  await saveStoredTokens('a1', 'r1');
  await saveStoredUser(user);
  fakeApi({ 'POST /auth/refresh': reply });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('authenticated'));
  expect(result.current.user).toEqual(user);
  await expect(getStoredTokens()).resolves.toEqual({ accessToken: 'a1', refreshToken: 'r1' });
});

it('no cierra la sesión si se pierde la conexión al renovar el token a mitad de uso', async () => {
  const api = fakeApi({
    'POST /auth/login': { body: session },
    'GET /routines': apiError(401, 'INVALID_TOKEN'),
    'POST /auth/refresh': 'offline',
  });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('anonymous'));
  await act(async () => {
    await result.current.login({ identifier: 'jorge_m', password: 'Sentadilla123' });
  });
  await act(async () => {
    await expect(apiClient.get('/routines')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
  expect(api.sent('POST /auth/refresh')).toHaveLength(1);
  expect(result.current.status).toBe('authenticated');
  expect((await getStoredTokens()).refreshToken).toBe('r1');
});

it('guarda la sesión en el almacenamiento seguro del móvil', async () => {
  fakeApi({ 'POST /auth/login': { body: session } });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('anonymous'));
  await act(async () => {
    await result.current.login({ identifier: 'jorge_m', password: 'Sentadilla123' });
  });
  await expect(SecureStore.getItemAsync('gymtracker.refresh_token')).resolves.toBe('r1');
  expect(JSON.parse((await SecureStore.getItemAsync('gymtracker.user')) ?? '')).toEqual(user);
});

it('inicia sesión con el formulario que espera el backend y usa el token', async () => {
  const api = fakeApi({ 'POST /auth/login': { body: session }, 'GET /routines': { body: [] } });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('anonymous'));
  await act(async () => {
    await result.current.login({ identifier: ' jorge_m ', password: 'a b&c1' });
  });
  expect(result.current.status).toBe('authenticated');
  expect(Object.fromEntries(new URLSearchParams(api.requests[0].body as string))).toEqual({
    username: 'jorge_m',
    password: 'a b&c1',
  });
  await apiClient.get('/routines');
  expect(api.requests[1].headers.Authorization).toBe('Bearer a1');
});

it('cierra sesión en local aunque el servidor no responda', async () => {
  const api = fakeApi({ 'POST /auth/login': { body: session }, 'POST /auth/logout': 'offline' });
  const { result } = await renderAuth();
  await waitFor(() => expect(result.current.status).toBe('anonymous'));
  await act(async () => {
    await result.current.login({ identifier: 'jorge_m', password: 'Sentadilla123' });
  });
  await act(async () => {
    await result.current.logout();
  });
  expect(api.sent('POST /auth/logout')[0].body).toEqual({ refresh_token: 'r1' });
  expect(result.current).toMatchObject({ status: 'anonymous', user: null });
  await expect(getStoredTokens()).resolves.toEqual({ accessToken: null, refreshToken: null });
});
