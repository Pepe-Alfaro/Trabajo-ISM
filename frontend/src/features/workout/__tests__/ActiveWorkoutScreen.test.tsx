import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { ToastProvider } from '@/core/components';
import { apiError, fakeApi } from '@/testing/fakeApi';
import { startExercise, startResponse } from '@/testing/workouts';

import { ActiveWorkoutScreen } from '../screens/ActiveWorkoutScreen';
import { useWorkoutStore } from '../store';

const mockNavigation = { goBack: jest.fn(), navigate: jest.fn() };

jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation }));
jest.mock('@/features/community', () => ({
  InviteFriendButton: () => null,
  PartnerCard: () => null,
  PendingInviteCard: () => null,
  VisibilityToggle: () => null,
}));

let user: ReturnType<typeof userEvent.setup>;
const press = (name: string | RegExp) => user.press(screen.getByRole('button', { name }));
const check = (name: string) => user.press(screen.getByRole('checkbox', { name }));
const sets = () => useWorkoutStore.getState().exercises[0].sets;

async function open(exercise: Parameters<typeof startExercise>[0] = {}) {
  const api = fakeApi({
    'POST /workouts': {
      status: 201,
      body: startResponse({ exercises: [startExercise({ target_sets: 2, ...exercise })] }),
    },
  });
  await useWorkoutStore.getState().startWorkout('r1');
  await render(
    <ToastProvider>
      <ActiveWorkoutScreen />
    </ToastProvider>,
  );
  return api;
}

beforeEach(() => {
  jest.useFakeTimers();
  user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  useWorkoutStore.setState(useWorkoutStore.getInitialState(), true);
});

afterEach(() => {
  jest.useRealTimers();
});

it('ofrece volver si no hay entreno', async () => {
  await render(<ActiveWorkoutScreen />);
  await press('Volver');
  expect(mockNavigation.goBack).toHaveBeenCalled();
});

it('registra una serie completa con el teclado', async () => {
  await open();
  await press('Peso, Serie 1: — kilos');
  for (const key of ['8', '2', 'Coma decimal', '5']) await press(key);
  expect(screen.getByText('Por lado: 25 + 5 + 1,25')).toBeOnTheScreen();
  await press('Siguiente: reps');
  await press('8');
  await press('Completar serie');

  expect(sets()[0]).toMatchObject({ weightKg: 82.5, reps: 8, completed: true });
  expect(sets()[1]).toMatchObject({ weightKg: 82.5, reps: 8, completed: false });
  expect(useWorkoutStore.getState().rest).not.toBeNull();
});

it('el teclado limita los dígitos y solo admite una coma', async () => {
  await open();
  await press('Peso, Serie 1: — kilos');
  for (const key of ['1', '2', '3', '4', '5', 'Coma decimal', 'Coma decimal', '7', '5', '9']) {
    await press(key);
  }
  await press('Cerrar teclado');
  expect(sets()[0].weightKg).toBe(1234.75);
});

it('los botones de sumar y restar parten del valor anterior y no bajan de cero', async () => {
  await open({ target_sets: 1, previous: [{ set_number: 1, weight_kg: 2, reps: 1 }] });
  await press(/^Peso, Serie 1/);
  await press('Sumar 2,5 kilos');
  await press('Cerrar teclado');
  expect(sets()[0].weightKg).toBe(4.5);
  await press(/^Peso, Serie 1/);
  await press('Restar 2,5 kilos');
  await press('Restar 2,5 kilos');
  await press('Cerrar teclado');
  expect(sets()[0].weightKg).toBe(0);
});

it('avisa si faltan datos o se salta una serie', async () => {
  await open();
  await check('Serie 1 completada');
  expect(screen.getByText('Introduce el peso y las repeticiones')).toBeOnTheScreen();
  await check('Serie 2 completada');
  expect(screen.getByText('Marca antes la serie anterior')).toBeOnTheScreen();
});

it('propone subir peso cuando se cumplieron todas las repeticiones', async () => {
  await open({
    target_reps: 8,
    previous: [
      { set_number: 1, weight_kg: 80, reps: 8 },
      { set_number: 2, weight_kg: 80, reps: 9 },
    ],
  });
  await press(/Probar con 82,5 kilos/);
  expect(sets().map((set) => set.weightKg)).toEqual([82.5, 82.5]);
  expect(screen.queryByRole('button', { name: /Probar con/ })).toBeNull();
});

it('no propone subir peso si alguna serie se quedó corta', async () => {
  await open({
    target_reps: 8,
    previous: [
      { set_number: 1, weight_kg: 80, reps: 8 },
      { set_number: 2, weight_kg: 80, reps: 7 },
    ],
  });
  expect(screen.queryByRole('button', { name: /Probar con/ })).toBeNull();
});

it('el teclado va por encima y deja pintado el descanso que hay detrás', async () => {
  await open({ previous: [{ set_number: 1, weight_kg: 80, reps: 8 }] });
  await check('Serie 1 completada');
  await press(/^Peso, Serie 2/);
  expect(screen.getByRole('button', { name: 'Cerrar teclado' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Saltar descanso' })).toBeOnTheScreen();
});

it('añade un drop set a la última serie con el botón', async () => {
  await open({ previous: [{ set_number: 1, weight_kg: 80, reps: 8 }] });
  await press('Añadir drop set');
  expect(sets().map((set) => set.isDrop ?? false)).toEqual([false, false, true]);
  expect(sets()[2].weightKg).toBe(sets()[1].weightKg);
});

it('añade un drop set a otra serie tocando su número', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  await open();
  await press('Opciones de Serie 1');
  await user.press(screen.getByText('Añadir drop set'));
  await act(async () => void jest.advanceTimersByTime(1000));
  expect(sets().map((set) => set.isDrop ?? false)).toEqual([false, true, false]);
  platform.restore();
});

describe('terminar', () => {
  const ready = { target_sets: 1, previous: [{ set_number: 1, weight_kg: 80, reps: 10 }] };

  it('no deja guardar sin series completadas', async () => {
    await open();
    await press('Terminar');
    expect(screen.getByText(/Aún no has completado ninguna serie/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Terminar y guardar' })).toBeNull();
  });

  it('guarda el entreno y muestra el resumen con el récord', async () => {
    const api = await open(ready);
    api.on('POST /workouts/w1/finish', {
      body: {
        id: 'w1',
        duration_seconds: 1800,
        exercise_count: 1,
        completed_sets: 1,
        total_volume_kg: 800,
        is_shared: false,
        records: [{ exercise_id: 1, exercise_name: 'Press banca', weight_kg: 80, reps: 10 }],
      },
    });
    await check('Serie 1 completada');
    await press('Terminar');
    await press('Terminar y guardar');
    await act(async () => void jest.advanceTimersByTime(2000));
    expect(api.sent('POST /workouts/w1/finish')).toHaveLength(1);
    expect(useWorkoutStore.getState().workoutId).toBeNull();
    expect(screen.getByText(/Press banca/)).toBeOnTheScreen();
  });

  it('sin conexión avisa y vuelve al inicio con el envío pendiente', async () => {
    const api = await open(ready);
    api.on('POST /workouts/w1/finish', 'offline');
    await check('Serie 1 completada');
    await press('Terminar');
    await press('Terminar y guardar');
    expect(screen.getByText(/se enviará automáticamente/)).toBeOnTheScreen();
    expect(mockNavigation.navigate).toHaveBeenCalledWith('MainTabs', { screen: 'Home' });
    expect(useWorkoutStore.getState().pendingFinish?.workoutId).toBe('w1');
  });

  it('mantiene el entreno abierto si el servidor lo rechaza', async () => {
    const api = await open(ready);
    api.on('POST /workouts/w1/finish', apiError(422, 'EXERCISE_NOT_FOUND'));
    await check('Serie 1 completada');
    await press('Terminar');
    await press('Terminar y guardar');
    expect(screen.getByText(/No se pudo finalizar el entrenamiento/)).toBeOnTheScreen();
    expect(useWorkoutStore.getState().workoutId).toBe('w1');
  });
});
