'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from './api';

interface ApiState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  reload: () => Promise<void>;
  setData: React.Dispatch<React.SetStateAction<T | null>>;
}

/** Fetch `path` on mount and whenever it changes; pass null to skip. */
export function useApi<T>(path: string | null): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [settledPath, setSettledPath] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (!path) return;
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<T>(path, ac.signal);
      if (!ac.signal.aborted) setData(result);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setError(err instanceof ApiError ? err : new ApiError(0, 'Something went wrong.'));
    } finally {
      if (!ac.signal.aborted) {
        setLoading(false);
        setSettledPath(path);
      }
    }
  }, [path]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    return () => controller.current?.abort();
  }, [load]);

  // Until the current path has settled, report loading so callers never render a stale "empty" state.
  return { data, error, loading: loading || (!!path && settledPath !== path), reload: load, setData };
}

export function useDebounced<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

/** Field-level errors from a 422 response, plus a general message for anything else. */
export function useFormErrors() {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const capture = useCallback((err: unknown) => {
    if (err instanceof ApiError) {
      setFields(err.fields ?? {});
      setGeneral(err.message);
    } else {
      setGeneral('Something went wrong. Please try again.');
    }
  }, []);
  const reset = useCallback(() => {
    setFields({});
    setGeneral(null);
  }, []);
  return { fields, general, setFields, setGeneral, capture, reset };
}
