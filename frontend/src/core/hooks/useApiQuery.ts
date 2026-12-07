import { useCallback, useEffect, useRef, useState } from 'react';

import { isApiError } from '@/core/api';

export interface UseApiQueryResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useApiQuery<T>(
  fetcher: () => Promise<T>,
  enabled = true,
): UseApiQueryResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const reload = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fetcher();
      if (reqId !== requestIdRef.current) return;
      setData(result);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (isApiError(err)) {
        setError(err.message);
      } else {
        setError('Ha ocurrido un error inesperado.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [fetcher]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void reload();
  }, [enabled, reload]);

  return { data, loading, error, reload };
}
