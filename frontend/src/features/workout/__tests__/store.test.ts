import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ExerciseSummary } from '@/features/exercises';
import { apiError, fakeApi } from '@/testing/fakeApi';
import { startExercise, startResponse } from '@/testing/workouts';

import { registerWorkoutNavigator, useWorkoutStore } from '../store';
import type { FinishWorkoutPayload } from '../types';

const initialState = useWorkoutStore.getInitialState();
const openWorkout = jest.fn();
const store = () => useWorkoutStore.getState();
const exercise = (index = 0) => store().exercises[index];
const setIds = (index = 0) => exercise(index).sets.map((set) => set.localId);
const values = (index = 0) => exercise(index).sets.map((set) => [set.weightKg, set.reps]);

const curl: ExerciseSummary = {
  id: 7,
  name: 'Curl',
  muscle_group: { id: 4, name: 'Bíceps' },
  is_bodyweight: false,
  equipment: 'mancuerna',
};

const summary = {
  id: 'w1',
  duration_seconds: 60,
  exercise_count: 1,
  completed_sets: 1,
  total_volume_kg: 800,
  is_shared: false,
};

async function start(...exercises: Parameters<typeof startExercise>[0][]) {
  const api = fakeApi({
    'POST /workouts': { status: 201, body: startResponse({ exercises: exercises.map(startExercise) }) },
  });
  await store().startWorkout('r1');
  return api;
}

function completeFirstSet() {
  store().updateSet(exercise().localId, setIds()[0], { weightKg: 80, reps: 10 });
  expect(store().toggleSetCompleted(exercise().localId, setIds()[0])).toBe('ok');
}

beforeEach(() => {
  useWorkoutStore.setState(initialState, true);
  registerWorkoutNavigator(openWorkout);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('empezar un entreno', () => {
  it('rellena las series con las anteriores y completa el resto con el objetivo', async () => {
    const api = await start({
      target_sets: 3,
      target_reps: 10,
      previous: [
        { set_number: 1, weight_kg: 80, reps: 8 },
        { set_number: 2, weight_kg: 75, reps: 9 },
      ],
    });
    expect(api.requests[0].body).toEqual({ routine_id: 'r1' });
    expect(values()).toEqual([[80, 8], [75, 9], [null, 10]]);
    expect(openWorkout).toHaveBeenCalledTimes(1);
  });

  it('usa peso 0 en ejercicios de peso corporal', async () => {
    await start({ target_sets: 1, exercise: { ...startExercise().exercise, is_bodyweight: true } });
    expect(values()).toEqual([[0, 10]]);
  });

  it('ante un conflicto pregunta y busca cuál es el entreno activo', async () => {
    fakeApi({
      'POST /workouts': { status: 409, body: { detail: { code: 'ACTIVE_WORKOUT_EXISTS', message: '' } } },
      'GET /workouts/active': { body: { id: 'remoto' } },
    });
    await store().startWorkout('r2');
    expect(store().conflictPrompt).toEqual({ pendingRoutineId: 'r2', activeWorkoutId: 'remoto' });
    expect(store().workoutId).toBeNull();
    expect(openWorkout).not.toHaveBeenCalled();
  });

  it('descarta el entreno en conflicto y empieza el que se había pedido', async () => {
    useWorkoutStore.setState({ conflictPrompt: { pendingRoutineId: 'r2', activeWorkoutId: 'remoto' } });
    const api = fakeApi({
      'DELETE /workouts/remoto': { status: 204 },
      'POST /workouts': { status: 201, body: startResponse({ id: 'w2' }) },
    });
    await store().resolveConflictDiscardAndStart();
    expect(api.requests.map((request) => request.route)).toEqual(['DELETE /workouts/remoto', 'POST /workouts']);
    expect(api.requests[1].body).toEqual({ routine_id: 'r2' });
    expect(store()).toMatchObject({ workoutId: 'w2', conflictPrompt: null });
  });

  it('propaga cualquier otro error', async () => {
    fakeApi({ 'POST /workouts': apiError(404, 'ROUTINE_NOT_FOUND') });
    await expect(store().startWorkout('r9')).rejects.toMatchObject({ code: 'ROUTINE_NOT_FOUND' });
  });
});

describe('editar series', () => {
  it('propaga el valor a las siguientes series que no se han tocado', async () => {
    await start({ target_sets: 4 });
    const id = exercise().localId;
    store().updateSet(id, setIds()[2], { weightKg: 60 });
    store().updateSet(id, setIds()[0], { weightKg: 80, reps: 8 });
    expect(values()).toEqual([[80, 8], [80, 8], [60, 8], [80, 8]]);
  });

  it('no propaga hacia atrás ni a series ya completadas', async () => {
    await start({ target_sets: 3 });
    const id = exercise().localId;
    completeFirstSet();
    store().updateSet(id, setIds()[2], { weightKg: 50 });
    expect(values().map(([weight]) => weight)).toEqual([80, 80, 50]);
    store().updateSet(id, setIds()[0], { weightKg: 85 });
    expect(values().map(([weight]) => weight)).toEqual([85, 85, 50]);
  });

  it('copia la última serie normal al añadir otra', async () => {
    await start({ target_sets: 1 });
    const id = exercise().localId;
    store().updateSet(id, setIds()[0], { weightKg: 80, reps: 8 });
    store().addDropSet(id, setIds()[0]);
    store().updateSet(id, setIds()[1], { weightKg: 40, reps: 15 });
    store().addSet(id);
    expect(values()).toEqual([[80, 8], [40, 15], [80, 8]]);
  });

  it('inserta el drop set detrás de los que ya cuelgan de la serie', async () => {
    await start({ target_sets: 2 });
    const id = exercise().localId;
    const [first, second] = setIds();
    store().addDropSet(id, first);
    const [, firstDrop] = setIds();
    store().addDropSet(id, first);
    expect(setIds()[1]).toBe(firstDrop);
    expect(setIds()[3]).toBe(second);
    expect(exercise().sets.map((set) => set.isDrop ?? false)).toEqual([false, true, true, false]);
    expect(exercise().sets.map((set) => set.setNumber)).toEqual([1, 2, 3, 4]);
  });

  it('no permite que la primera serie sea un drop set', async () => {
    await start({ target_sets: 2 });
    store().setDropSet(exercise().localId, setIds()[0], true);
    store().setDropSet(exercise().localId, setIds()[1], true);
    expect(exercise().sets.map((set) => set.isDrop ?? false)).toEqual([false, true]);
  });

  it('renumera al borrar una serie y cancela su descanso', async () => {
    await start({ target_sets: 3 });
    completeFirstSet();
    expect(store().rest).not.toBeNull();
    store().removeSet(exercise().localId, setIds()[0]);
    expect(exercise().sets.map((set) => set.setNumber)).toEqual([1, 2]);
    expect(store().rest).toBeNull();
  });
});

describe('completar series y descanso', () => {
  it('exige peso, repeticiones y respetar el orden', async () => {
    await start({ target_sets: 2 });
    const id = exercise().localId;
    expect(store().toggleSetCompleted(id, setIds()[0])).toBe('missing');
    store().updateSet(id, setIds()[0], { weightKg: 0, reps: 0 });
    expect(store().toggleSetCompleted(id, setIds()[0])).toBe('missing');
    store().updateSet(id, setIds()[0], { reps: 5 });
    expect(store().toggleSetCompleted(id, setIds()[1])).toBe('order');
    expect(store().toggleSetCompleted(id, setIds()[0])).toBe('ok');
    expect(store().toggleSetCompleted(id, setIds()[1])).toBe('ok');
  });

  it('arranca el descanso y lo quita al desmarcar', async () => {
    await start({ rest_seconds: 120 });
    const before = Date.now();
    completeFirstSet();
    expect(store().rest).toMatchObject({ totalSeconds: 120, setLocalId: setIds()[0] });
    expect(store().rest?.endsAt).toBeGreaterThanOrEqual(before + 120_000);
    store().toggleSetCompleted(exercise().localId, setIds()[0]);
    expect(store().rest).toBeNull();
  });

  it('no descansa entre una serie y su drop set', async () => {
    await start({ target_sets: 1 });
    store().addDropSet(exercise().localId, setIds()[0]);
    completeFirstSet();
    expect(store().rest).toBeNull();
  });

  it('ajusta el descanso y lo termina si se queda sin tiempo', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-16T10:00:00Z') });
    await start({ rest_seconds: 60 });
    completeFirstSet();
    store().adjustRest(15);
    expect(store().rest).toMatchObject({ endsAt: Date.now() + 75_000, totalSeconds: 75 });
    store().adjustRest(-15);
    expect(store().rest?.totalSeconds).toBe(75);
    store().adjustRest(-60);
    expect(store().rest).toBeNull();
  });
});

describe('añadir y quitar ejercicios', () => {
  it('carga las series anteriores sin pisar lo que ya se ha escrito', async () => {
    const api = await start({});
    api.on('GET /workouts/previous', async () => {
      store().updateSet(exercise(1).localId, setIds(1)[0], { weightKg: 30 });
      return { body: { 7: [{ set_number: 1, weight_kg: 25, reps: 12 }] } };
    });
    await store().addExercises([curl]);
    expect(values(1)).toEqual([[30, 12]]);
    expect(exercise(1).previous).toEqual([{ setNumber: 1, weightKg: 25, reps: 12 }]);
  });

  it('funciona sin conexión', async () => {
    const api = await start({});
    api.on('GET /workouts/previous', 'offline');
    await store().addExercises([curl]);
    expect(store().exercises).toHaveLength(2);
    expect(values(1)).toEqual([[null, null]]);
  });

  it('al quitar un ejercicio cancela su descanso', async () => {
    await start({}, {});
    completeFirstSet();
    store().removeExercise(exercise().localId);
    expect(store().exercises).toHaveLength(1);
    expect(store()).toMatchObject({ rest: null, lastCompletedExerciseLocalId: null });
  });
});

describe('terminar', () => {
  it('no envía nada si no hay ninguna serie completada', async () => {
    const api = await start({});
    await expect(store().finishWorkout()).resolves.toMatchObject({ ok: false, reason: 'empty' });
    expect(api.requests).toHaveLength(1);
    expect(store().workoutId).toBe('w1');
  });

  it('envía las series con su orden y limpia el entreno', async () => {
    const api = await start({ target_sets: 1 }, { target_sets: 1 });
    completeFirstSet();
    store().addDropSet(exercise().localId, setIds()[0]);
    api.on('POST /workouts/w1/finish', { body: summary });

    await expect(store().finishWorkout()).resolves.toEqual({ ok: true, summary });
    const payload = api.sent('POST /workouts/w1/finish')[0].body as FinishWorkoutPayload;
    expect(payload.exercises.map((item) => item.position)).toEqual([0, 1]);
    expect(payload.exercises[0].sets).toEqual([
      { set_number: 1, weight_kg: 80, reps: 10, completed: true, is_drop: false },
      { set_number: 2, weight_kg: 80, reps: 1, completed: false, is_drop: true },
    ]);
    expect(store()).toMatchObject({ workoutId: null, exercises: [], pendingFinish: null, rest: null });
  });

  it('sin conexión lo deja pendiente y lo envía después con la hora original', async () => {
    const api = await start({});
    completeFirstSet();
    api.on('POST /workouts/w1/finish', 'offline');
    await expect(store().finishWorkout()).resolves.toMatchObject({ ok: false, reason: 'offline' });
    expect(store().workoutId).toBeNull();
    await expect(store().retryPendingFinish()).resolves.toBeNull();
    expect(store().pendingFinish?.workoutId).toBe('w1');

    api.on('POST /workouts/w1/finish', { body: summary });
    await expect(store().retryPendingFinish()).resolves.toEqual(summary);
    expect(store().pendingFinish).toBeNull();
    const bodies = api.sent('POST /workouts/w1/finish').map((request) => request.body);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  it('conserva el entreno si el servidor falla', async () => {
    const api = await start({});
    completeFirstSet();
    api.on('POST /workouts/w1/finish', { status: 500 });
    await expect(store().finishWorkout()).resolves.toMatchObject({ ok: false, reason: 'error' });
    expect(store().workoutId).toBe('w1');
    expect(exercise().sets[0].completed).toBe(true);
  });

  it('olvida el envío pendiente si el entreno ya no existe en el servidor', async () => {
    useWorkoutStore.setState({
      pendingFinish: { workoutId: 'w1', payload: { finished_at: '', exercises: [] } },
    });
    fakeApi({ 'POST /workouts/w1/finish': apiError(404, 'WORKOUT_NOT_FOUND') });
    await store().retryPendingFinish();
    expect(store().pendingFinish).toBeNull();
  });

  it('descarta en local aunque no haya conexión', async () => {
    const api = await start({});
    api.on('DELETE /workouts/w1', 'offline');
    await store().discardWorkout();
    expect(store().workoutId).toBeNull();
  });
});

describe('recuperar al abrir la app', () => {
  it('mantiene el entreno si el servidor tiene el mismo', async () => {
    const api = await start({});
    api.on('GET /workouts/active', { body: { id: 'w1' } });
    await expect(store().recoverOnAppStart()).resolves.toBe(false);
    expect(store().workoutId).toBe('w1');
  });

  it('mantiene el entreno sin conexión', async () => {
    const api = await start({});
    api.on('GET /workouts/active', 'offline');
    await expect(store().recoverOnAppStart()).resolves.toBe(false);
    expect(store().workoutId).toBe('w1');
  });

  it('cierra el entreno si el servidor ya no lo tiene', async () => {
    const api = await start({});
    api.on('GET /workouts/active', apiError(404, 'NO_ACTIVE_WORKOUT'));
    await expect(store().recoverOnAppStart()).resolves.toBe(true);
    expect(store().workoutId).toBeNull();
  });

  it('avisa si hay un entreno activo que no está en este móvil', async () => {
    fakeApi({ 'GET /workouts/active': { body: { id: 'otro' } }, 'DELETE /workouts/otro': { status: 204 } });
    await store().recoverOnAppStart();
    expect(store().remoteActiveConflictId).toBe('otro');
    await store().discardRemoteActiveWorkout();
    expect(store().remoteActiveConflictId).toBeNull();
  });

  it('descarta un entreno de más de 12 horas', async () => {
    const api = await start({});
    useWorkoutStore.setState({ startedAt: new Date(Date.now() - 13 * 3_600_000).toISOString() });
    api.on('DELETE /workouts/w1', { status: 204 });
    await expect(store().dropStaleWorkout()).resolves.toBe(true);
    expect(api.sent('DELETE /workouts/w1')).toHaveLength(1);
    expect(store().workoutId).toBeNull();
  });

  it('guarda el entreno en el móvil y lo recupera', async () => {
    await start({});
    completeFirstSet();
    const saved = await AsyncStorage.getItem('gymtracker-active-workout');
    useWorkoutStore.setState(initialState, true);
    await AsyncStorage.setItem('gymtracker-active-workout', saved ?? '');
    await useWorkoutStore.persist.rehydrate();
    expect(store().workoutId).toBe('w1');
    expect(exercise().sets[0]).toMatchObject({ weightKg: 80, reps: 10, completed: true });
  });
});
