import { isMockMode } from './mock';
import type { ApiError, ApiValidationErrorItem, RequestOptions } from './types';

export const USE_MOCKS = isMockMode;

const DEFAULT_API_URL = 'http://localhost:8000/api/v1';

function resolveBaseUrl(): string {
  const raw = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).trim().replace(/\/+$/, '');
  if (raw.endsWith('/api/v1')) {
    return raw;
  }
  return `${raw}/api/v1`;
}

export const API_BASE_URL = resolveBaseUrl();

type AuthHandlers = {
  getAccessToken: () => string | null;
  refreshAccessToken: () => Promise<string | null>;
  onUnauthorized: () => Promise<void> | void;
};

let authHandlers: AuthHandlers = {
  getAccessToken: () => null,
  refreshAccessToken: async () => null,
  onUnauthorized: () => undefined,
};

let pendingRefreshPromise: Promise<string | null> | null = null;

export function configureApiAuth(handlers: AuthHandlers): void {
  authHandlers = handlers;
}

export function isApiError(error: unknown): error is ApiError {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as Partial<ApiError>;
  return (
    typeof candidate.status === 'number' &&
    typeof candidate.code === 'string' &&
    typeof candidate.message === 'string'
  );
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${normalizedPath}`;
  if (!params) return url;

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      searchParams.append(key, String(value));
    }
  }
  const queryString = searchParams.toString();
  return queryString ? `${url}?${queryString}` : url;
}

type BackendErrorEnvelope = {
  error?: {
    code?: unknown;
    message?: unknown;
    field?: unknown;
  };
  detail?: unknown;
};

function isValidationArray(value: unknown): value is ApiValidationErrorItem[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        Array.isArray((item as ApiValidationErrorItem).loc) &&
        typeof (item as ApiValidationErrorItem).msg === 'string',
    )
  );
}

function parseErrorPayload(status: number, payload: unknown): ApiError {
  if (typeof payload === 'object' && payload !== null) {
    const data = payload as BackendErrorEnvelope;

    // Formato real del backend actual (app/core/errors.py): { error: { code, message, field } }
    if (typeof data.error === 'object' && data.error !== null) {
      return {
        status,
        code: typeof data.error.code === 'string' ? data.error.code : 'API_ERROR',
        message:
          typeof data.error.message === 'string'
            ? data.error.message
            : 'Ha ocurrido un error en la petición',
        field: typeof data.error.field === 'string' ? data.error.field : null,
      };
    }

    // Formato alternativo FastAPI detail objeto: { detail: { code, message, field } }
    if (
      typeof data.detail === 'object' &&
      data.detail !== null &&
      !Array.isArray(data.detail)
    ) {
      const detailObj = data.detail as Record<string, unknown>;
      return {
        status,
        code: typeof detailObj.code === 'string' ? detailObj.code : 'API_ERROR',
        message:
          typeof detailObj.message === 'string'
            ? detailObj.message
            : 'Ha ocurrido un error en la petición',
        field: typeof detailObj.field === 'string' ? detailObj.field : null,
      };
    }

    // Errores de validación de Pydantic (422)
    if (isValidationArray(data.detail)) {
      const first = data.detail[0];
      const lastLoc = first?.loc[first.loc.length - 1];
      return {
        status,
        code: 'VALIDATION_ERROR',
        message: first?.msg ?? 'Datos no válidos',
        field: typeof lastLoc === 'string' ? lastLoc : null,
        details: data.detail,
      };
    }

    if (typeof data.detail === 'string') {
      return {
        status,
        code: 'API_ERROR',
        message: data.detail,
        field: null,
      };
    }
  }

  return {
    status,
    code: 'HTTP_ERROR',
    message: `Error ${status} al comunicar con el servidor`,
    field: null,
  };
}

async function getRefreshedTokenSingleFlight(): Promise<string | null> {
  if (!pendingRefreshPromise) {
    pendingRefreshPromise = authHandlers.refreshAccessToken().finally(() => {
      pendingRefreshPromise = null;
    });
  }
  return pendingRefreshPromise;
}

function shouldSkipRefresh(path: string): boolean {
  return (
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh')
  );
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  options: RequestOptions = {},
  hasRetried = false,
): Promise<T> {
  const url = buildUrl(path, options.params);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };

  const token = authHandlers.getAccessToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    if (typeof body === 'string' || body instanceof FormData) {
      serializedBody = body;
    } else if (body instanceof URLSearchParams) {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/x-www-form-urlencoded';
      serializedBody = body.toString();
    } else {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
      serializedBody = JSON.stringify(body);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: serializedBody,
      signal: options.signal,
    });
  } catch (err) {
    throw {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'No se pudo conectar con el servidor. Comprueba tu conexión.',
      field: null,
      details: err instanceof Error ? undefined : undefined,
    } satisfies ApiError;
  }

  if (response.status === 401 && !hasRetried && !shouldSkipRefresh(path)) {
    const newToken = await getRefreshedTokenSingleFlight();
    if (newToken) {
      const nextHeaders = { ...options.headers, Authorization: `Bearer ${newToken}` };
      return request<T>(method, path, body, { ...options, headers: nextHeaders }, true);
    }
    await authHandlers.onUnauthorized();
  } else if (response.status === 401 && hasRetried && !shouldSkipRefresh(path)) {
    await authHandlers.onUnauthorized();
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  let parsedBody: unknown = null;
  if (contentType.includes('application/json')) {
    try {
      parsedBody = await response.json();
    } catch {
      parsedBody = null;
    }
  } else {
    const text = await response.text();
    parsedBody = text || null;
  }

  if (!response.ok) {
    throw parseErrorPayload(response.status, parsedBody);
  }

  return parsedBody as T;
}

export const apiClient = {
  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>('GET', path, undefined, options);
  },
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('POST', path, body, options);
  },
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('PUT', path, body, options);
  },
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('PATCH', path, body, options);
  },
  delete<T = void>(path: string, options?: RequestOptions): Promise<T> {
    return request<T>('DELETE', path, undefined, options);
  },
  deleteWithBody<T = void>(path: string, body: unknown, options?: RequestOptions): Promise<T> {
    return request<T>('DELETE', path, body, options);
  },
};
