import { renderHook, waitFor } from '@testing-library/react-native';

import { addDays, startOfWeek } from '@/core/format';
import { fakeApi } from '@/testing/fakeApi';

import { lastDoneFor, useTrainingOverview } from '../overview';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useFocusEffect: (effect: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));

const monday = startOfWeek(new Date());

const routine = (name: string) => ({
  id: name,
  name,
  exercise_count: 1,
  muscle_groups: [],
  updated_at: monday.toISOString(),
});

const workout = (routineName: string | null, date: Date, volume: number) => ({
  id: `${routineName}-${date.toISOString()}`,
  routine_name: routineName,
  started_at: date.toISOString(),
  duration_seconds: 3600,
  exercise_count: 1,
  completed_sets: 1,
  total_volume_kg: volume,
  is_shared: false,
});

async function overview(routines: unknown[], items: unknown[]) {
  fakeApi({ 'GET /routines': { body: routines }, 'GET /history': { body: { items, total: items.length } } });
  const { result } = await renderHook(() => useTrainingOverview());
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result.current;
}

it('compara el volumen de esta semana con el de la anterior', async () => {
  const { data } = await overview(
    [],
    [
      workout('Empuje', monday, 1000),
      workout(null, monday, 500),
      workout('Pierna', addDays(monday, -1), 800),
      workout('Pierna', addDays(monday, -7), 200),
      workout('Pierna', addDays(monday, -8), 9999),
    ],
  );
  expect(data?.week).toMatchObject({ workouts: 2, volumeKg: 1500, volumeChangePct: 50 });
});

it('no calcula el cambio si la semana anterior no se entrenó', async () => {
  const { data } = await overview([], [workout('Empuje', monday, 1000)]);
  expect(data?.week.volumeChangePct).toBeNull();
});

it('sugiere la rutina que lleva más tiempo sin hacerse', async () => {
  const items = [workout('empuje ', addDays(monday, -1), 1), workout('Pierna', addDays(monday, -5), 1)];
  const done = await overview([routine('Empuje'), routine('Pierna')], items);
  expect(done.data?.suggested?.name).toBe('Pierna');
  expect(lastDoneFor(done.data, ' EMPUJE')).toEqual(addDays(monday, -1));

  const withNew = await overview([routine('Empuje'), routine('Pierna'), routine('Tirón')], items);
  expect(withNew.data?.suggested?.name).toBe('Tirón');
});

it('muestra el mensaje de error si no hay conexión', async () => {
  fakeApi({ 'GET /routines': 'offline', 'GET /history': 'offline' });
  const { result } = await renderHook(() => useTrainingOverview());
  await waitFor(() => expect(result.current.error).toMatch(/No se pudo conectar/));
  expect(result.current.data).toBeNull();
});
