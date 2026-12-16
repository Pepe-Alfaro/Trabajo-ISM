import { apiError, fakeApi } from '@/testing/fakeApi';

import { API_BASE_URL, apiClient, configureApiAuth, isApiError } from '..';

const refreshAccessToken = jest.fn();
const onUnauthorized = jest.fn();
let token: string | null;

beforeEach(() => {
  token = 'viejo';
  refreshAccessToken.mockReset().mockImplementation(async () => (token = 'nuevo'));
  configureApiAuth({ getAccessToken: () => token, refreshAccessToken, onUnauthorized });
});

const requireToken = (valid: string) => (request: { headers: Record<string, string> }) =>
  request.headers.Authorization === `Bearer ${valid}`
    ? { body: { ok: true } }
    : apiError(401, 'INVALID_TOKEN');

describe('peticiones', () => {
  it('envía el token, el cuerpo en JSON y solo los parámetros con valor', async () => {
    const api = fakeApi({ 'GET /exercises': { body: [] }, 'POST /workouts': { status: 201 } });
    await apiClient.get('exercises', { params: { q: 'press banca', limit: 0, grupo: undefined } });
    await apiClient.post('/workouts', { routine_id: null });

    expect(api.requests[0].query).toEqual({ q: 'press banca', limit: '0' });
    expect(api.requests[0].headers.Authorization).toBe('Bearer viejo');
    expect(api.requests[1].headers['Content-Type']).toBe('application/json');
    expect(api.requests[1].body).toEqual({ routine_id: null });
    expect(API_BASE_URL).toMatch(/\/api\/v1$/);
  });

  it('no fija el tipo de contenido al subir un formulario', async () => {
    const api = fakeApi({ 'PUT /users/me/avatar': {} });
    const form = new FormData();
    await apiClient.put('/users/me/avatar', form);
    expect(api.requests[0].headers['Content-Type']).toBeUndefined();
    expect(api.requests[0].body).toBe(form);
  });

  it('devuelve undefined en un 204', async () => {
    fakeApi({ 'DELETE /workouts/1': { status: 204 } });
    await expect(apiClient.delete('/workouts/1')).resolves.toBeUndefined();
  });
});

describe('errores', () => {
  it.each([
    [
      { error: { code: 'EMAIL_TAKEN', message: 'Ya existe', field: 'email' } },
      { code: 'EMAIL_TAKEN', message: 'Ya existe', field: 'email' },
    ],
    [
      { detail: { code: 'ACTIVE_WORKOUT_EXISTS', message: 'Ya hay uno' } },
      { code: 'ACTIVE_WORKOUT_EXISTS', message: 'Ya hay uno', field: null },
    ],
    [
      { detail: [{ loc: ['body', 'username'], msg: 'Muy corto', type: 'string' }] },
      { code: 'VALIDATION_ERROR', message: 'Muy corto', field: 'username' },
    ],
    [{ detail: 'Not Found' }, { code: 'API_ERROR', message: 'Not Found' }],
    [null, { code: 'HTTP_ERROR' }],
  ])('entiende la respuesta %j', async (body, expected) => {
    fakeApi({ 'GET /x': { status: 422, body } });
    const error = await apiClient.get('/x').catch((err: unknown) => err);
    expect(isApiError(error)).toBe(true);
    expect(error).toMatchObject({ status: 422, ...expected });
  });

  it('convierte un fallo de conexión en NETWORK_ERROR sin cerrar la sesión', async () => {
    fakeApi({ 'GET /x': 'offline' });
    await expect(apiClient.get('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    expect(refreshAccessToken).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe('renovación del token', () => {
  it('renueva una vez y repite la petición', async () => {
    const api = fakeApi({ 'GET /me': requireToken('nuevo') });
    await expect(apiClient.get('/me')).resolves.toEqual({ ok: true });
    expect(api.requests).toHaveLength(2);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('comparte la renovación entre peticiones simultáneas', async () => {
    fakeApi({ 'GET /a': requireToken('nuevo'), 'GET /b': requireToken('nuevo') });
    await Promise.all([apiClient.get('/a'), apiClient.get('/b')]);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('cierra la sesión si no se puede renovar', async () => {
    refreshAccessToken.mockResolvedValue(null);
    fakeApi({ 'GET /me': requireToken('nuevo') });
    await expect(apiClient.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('no entra en bucle si el token nuevo tampoco vale', async () => {
    const api = fakeApi({ 'GET /me': requireToken('otro') });
    await expect(apiClient.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(api.requests).toHaveLength(2);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('no intenta renovar cuando falla el propio login', async () => {
    fakeApi({ 'POST /auth/login': apiError(401, 'INVALID_CREDENTIALS') });
    await expect(apiClient.post('/auth/login')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});
