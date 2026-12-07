import { useCallback, useEffect, useRef, useState } from 'react';

import { useToast } from '@/core/components';

import { listRequests } from '../api';
import type { TrainingRequestItem } from '../types';

const POLL_INTERVAL_MS = 15_000;

export type UseIncomingRequestsResult = {
  count: number;
  requests: TrainingRequestItem[];
  reload: () => Promise<void>;
};

export function useIncomingRequests(enabled: boolean): UseIncomingRequestsResult {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<TrainingRequestItem[]>([]);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      const items = await listRequests('received', 'pending');
      if (initializedRef.current) {
        const newReq = items.find((item) => !knownIdsRef.current.has(item.id));
        if (newReq) {
          showToast({
            message: `Nueva solicitud de @${newReq.from.username}`,
            type: 'info',
          });
        }
      }
      knownIdsRef.current = new Set(items.map((item) => item.id));
      initializedRef.current = true;
      setRequests(items);
    } catch {
      // Silencioso en polling periódico
    }
  }, [enabled, showToast]);

  useEffect(() => {
    if (!enabled) {
      setRequests([]);
      knownIdsRef.current = new Set();
      initializedRef.current = false;
      return;
    }

    void reload();
    const intervalId = setInterval(() => {
      void reload();
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [enabled, reload]);

  return {
    count: requests.length,
    requests,
    reload,
  };
}
