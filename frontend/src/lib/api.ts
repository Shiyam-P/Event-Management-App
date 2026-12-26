export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = 'ERROR',
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password'];

let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  refreshInFlight ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshInFlight = null), 0);
    });
  return refreshInFlight;
}

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: Body;
  signal?: AbortSignal;
}

async function request<T>(path: string, { method = 'GET', body, signal }: Options = {}, retried = false): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: isForm || body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal,
      cache: 'no-store',
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, 'Unable to connect. Please check your internet connection.', 'NETWORK');
  }

  if (res.status === 401 && !retried && !NO_REFRESH.some((p) => path.startsWith(p))) {
    if (await refreshSession()) return request<T>(path, { method, body, signal }, true);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error ?? {};
    const message =
      res.status === 429
        ? e.message ?? 'Too many requests. Please wait a moment and try again.'
        : res.status >= 500 && !e.message
          ? 'Something went wrong. Please try again.'
          : (e.message ?? `Request failed (${res.status})`);
    throw new ApiError(res.status, message, e.code ?? 'ERROR', e.details?.fields ?? {});
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body: Body = {}) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body: Body) => request<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string, body?: Body) => request<T>(path, { method: 'DELETE', body }),
};

export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : '';
}

export function errorMessage(err: unknown) {
  if (err instanceof ApiError) return err.message;
  return 'Something went wrong. Please try again.';
}
