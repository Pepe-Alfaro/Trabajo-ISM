import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import { isApiError } from '@/core/api';
import { addDays, startOfWeek } from '@/core/format';
import { listHistory, type HistoryItem } from '@/features/history';
import { listRoutines, type RoutineSummary } from '@/features/routines';

export type WeekStats = {
  start: Date;
  end: Date;
  workouts: number;
  volumeKg: number;
  volumeChangePct: number | null;
};

export type TrainingOverview = {
  routines: RoutineSummary[];
  recent: HistoryItem[];
  lastDoneByRoutine: Record<string, Date>;
  week: WeekStats;
  lastWorkout: HistoryItem | null;
  suggested: RoutineSummary | null;
};

function computeOverview(routines: RoutineSummary[], recent: HistoryItem[]): TrainingOverview {
  const now = new Date();
  const weekStart = startOfWeek(now);
  const prevWeekStart = addDays(weekStart, -7);

  let workouts = 0;
  let volumeKg = 0;
  let prevVolume = 0;
  const lastDoneByRoutine: Record<string, Date> = {};

  for (const item of recent) {
    const date = new Date(item.started_at);
    if (date >= weekStart) {
      workouts += 1;
      volumeKg += item.total_volume_kg;
    } else if (date >= prevWeekStart) {
      prevVolume += item.total_volume_kg;
    }
    if (item.routine_name) {
      const key = item.routine_name.trim().toLowerCase();
      const known = lastDoneByRoutine[key];
      if (!known || date > known) {
        lastDoneByRoutine[key] = date;
      }
    }
  }

  const suggested =
    routines.length === 0
      ? null
      : [...routines].sort((a, b) => {
          const da = lastDoneByRoutine[a.name.trim().toLowerCase()]?.getTime() ?? 0;
          const db = lastDoneByRoutine[b.name.trim().toLowerCase()]?.getTime() ?? 0;
          return da - db;
        })[0];

  return {
    routines,
    recent,
    lastDoneByRoutine,
    week: {
      start: weekStart,
      end: addDays(weekStart, 6),
      workouts,
      volumeKg,
      volumeChangePct: prevVolume > 0 ? ((volumeKg - prevVolume) / prevVolume) * 100 : null,
    },
    lastWorkout: recent[0] ?? null,
    suggested,
  };
}

export function lastDoneFor(overview: TrainingOverview | null, routineName: string): Date | null {
  if (!overview) return null;
  return overview.lastDoneByRoutine[routineName.trim().toLowerCase()] ?? null;
}

export function useTrainingOverview(): {
  data: TrainingOverview | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  reload: (asRefresh?: boolean) => Promise<void>;
} {
  const [data, setData] = useState<TrainingOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const hasDataRef = useRef(false);

  const reload = useCallback(async (asRefresh = false) => {
    const requestId = ++requestRef.current;
    if (asRefresh) {
      setRefreshing(true);
    } else if (!hasDataRef.current) {
      setLoading(true);
    }
    setError(null);
    try {
      const [routines, history] = await Promise.all([
        listRoutines(),
        listHistory({ limit: 100, offset: 0 }),
      ]);
      if (requestId !== requestRef.current) return;
      hasDataRef.current = true;
      setData(computeOverview(routines, history.items));
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError(isApiError(err) ? err.message : 'No se pudo cargar tu resumen.');
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload(false);
    }, [reload]),
  );

  return { data, loading, refreshing, error, reload };
}
