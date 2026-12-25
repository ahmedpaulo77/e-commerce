import type { AuthSession } from '../types';

const TOKEN_KEY = 'hd_access_token';
export const AUTH_EVENT = 'hd-auth-change';

let accessToken: string | null = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_KEY) : null;

export class ApiError extends Error {
  status: number;
  code: string;
  field?: string;
  issues?: Array<{ path: string; message: string }>;

  constructor(
    message: string,
    status: number,
    code = 'REQUEST_FAILED',
    field?: string,
    issues?: Array<{ path: string; message: string }>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = field;
    this.issues = issues;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

function emitSession(session: AuthSession | null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<AuthSession | null>(AUTH_EVENT, { detail: session }));
  }
}

export function applySession(session: AuthSession | null): void {
  accessToken = session?.accessToken ?? null;
  if (typeof window !== 'undefined') {
    if (accessToken) window.localStorage.setItem(TOKEN_KEY, accessToken);
    else window.localStorage.removeItem(TOKEN_KEY);
  }
  emitSession(session);
}

let refreshInFlight: Promise<AuthSession | null> | null = null;

async function performRefresh(): Promise<AuthSession | null> {
  try {
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      applySession(null);
      return null;
    }
    const session = (await res.json()) as AuthSession;
    applySession(session);
    return session;
  } catch {
    applySession(null);
    return null;
  }
}

// Refresh tokens rotate on every use, so concurrent 401s must share one refresh
// call instead of racing each other (which the server treats as token reuse).
export function tryRefreshSession(): Promise<AuthSession | null> {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  skipRefresh?: boolean;
  signal?: AbortSignal;
}

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!res.ok) {
    const err = (payload as { error?: { message?: string; code?: string; field?: string; issues?: Array<{ path: string; message: string }> } } | null)?.error;
    throw new ApiError(
      err?.message || `Request failed (${res.status})`,
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.field,
      err?.issues
    );
  }
  return payload as T;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {}, skipRefresh = false, signal } = options;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const makeRequest = (token: string | null) =>
    fetch(`/api${path}`, {
      method,
      credentials: 'include',
      signal,
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });

  let res = await makeRequest(accessToken);
  const isAuthEndpoint = path.startsWith('/auth/');
  if (res.status === 401 && !skipRefresh && !isAuthEndpoint) {
    const session = await tryRefreshSession();
    if (session) res = await makeRequest(session.accessToken);
  }
  return parseResponse<T>(res);
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiFetch<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiFetch<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiFetch<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiFetch<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    apiFetch<T>(path, { ...options, method: 'DELETE' }),
};
