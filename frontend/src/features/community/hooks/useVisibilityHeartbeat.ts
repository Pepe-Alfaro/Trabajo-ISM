import { useEffect, useRef } from 'react';

import { isApiError } from '@/core/api';

import { updateVisibility } from '../api';
import { getCurrentLocationCoords } from '../location';

const HEARTBEAT_INTERVAL_MS = 30_000;

type UseVisibilityHeartbeatParams = {
  active: boolean;
  muscleGroupId: number | null;
  onLostVisibility?: () => void;
};

export function useVisibilityHeartbeat({
  active,
  muscleGroupId,
  onLostVisibility,
}: UseVisibilityHeartbeatParams): void {
  const muscleGroupRef = useRef(muscleGroupId);
  muscleGroupRef.current = muscleGroupId;

  const onLostRef = useRef(onLostVisibility);
  onLostRef.current = onLostVisibility;

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    const intervalId = setInterval(() => {
      void (async () => {
        try {
          const coords = await getCurrentLocationCoords().catch(() => null);
          if (cancelled || !coords) return;
          await updateVisibility({
            lat: coords.lat,
            lon: coords.lon,
            muscle_group_id: muscleGroupRef.current,
          });
        } catch (err) {
          if (cancelled) return;
          if (isApiError(err) && err.status === 404) {
            onLostRef.current?.();
          }
        }
      })();
    }, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [active]);
}
