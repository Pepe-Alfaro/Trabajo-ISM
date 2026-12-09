import { useCallback, useEffect, useState } from 'react';

import { listRequests } from '../api';
import type { TrainingRequestItem } from '../types';

const POLL_INTERVAL_MS = 8_000;

export type UseIncomingRequestsResult = {
  count: number;
  requests: TrainingRequestItem[];
  reload: () => Promise<void>;
};

export function useIncomingRequests(enabled: boolean): UseIncomingRequestsResult {
  const [requests, setRequests] = useState<TrainingRequestItem[]>([]);

  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      setRequests(await listRequests('received', 'pending'));
    } catch {
      return;
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setRequests([]);
      return;
    }
    void reload();
    const intervalId = setInterval(() => void reload(), POLL_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [enabled, reload]);

  return { count: requests.length, requests, reload };
}
