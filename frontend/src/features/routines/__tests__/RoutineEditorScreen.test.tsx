import { act, render, screen, userEvent } from '@testing-library/react-native';

import { ToastProvider } from '@/core/components';
import type { ExerciseSummary } from '@/features/exercises';
import { apiError, fakeApi } from '@/testing/fakeApi';

import { RoutineEditorScreen } from '../screens/RoutineEditorScreen';

const mockListeners = new Map<string, (event: unknown) => void>();
const mockNavigation = {
  goBack: jest.fn(),
  dispatch: jest.fn(),
  addListener: (name: string, listener: (event: unknown) => void) => {
    mockListeners.set(name, listener);
    return () => undefined;
  },
};
let mockParams: object | undefined;
let mockPick: (exercises: ExerciseSummary[]) => void;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('@/features/community/CommunityContext', () => ({ useOptionalCommunity: () => null }));
jest.mock('@/features/exercises', () => ({
  ExercisePicker: ({ onConfirm }: { onConfirm: typeof mockPick }) => {
    mockPick = onConfirm;
    return null;
  },
}));

const exercise = (id: number, name: string): ExerciseSummary => ({
  id,
  name,
  muscle_group: { id: 1, name: 'Pecho' },
  is_bodyweight: false,
  equipment: 'barra',
});

const routine = {
  id: 'r1',
  name: 'Empuje',
  created_at: '',
  updated_at: '',
  exercises: [
    { id: 'b', position: 1, sets: 3, reps: 10, rest_seconds: 60, exercise: exercise(2, 'Fondos') },
    { id: 'a', position: 0, sets: 4, reps: 8, rest_seconds: 120, exercise: exercise(1, 'Press banca') },
  ],
};

const press = (name: string | RegExp) => userEvent.press(screen.getByRole('button', { name }));
const nameInput = () => screen.getByPlaceholderText('Push, Pierna, Full body…');

async function open(params?: object) {
  mockParams = params;
  await render(
    <ToastProvider>
      <RoutineEditorScreen />
    </ToastProvider>,
  );
}

async function tryToLeave() {
  const preventDefault = jest.fn();
  const event = { preventDefault, data: { action: { type: 'GO_BACK' } } };
  await act(async () => mockListeners.get('beforeRemove')?.(event));
  return preventDefault;
}

it('exige nombre y al menos un ejercicio', async () => {
  const api = fakeApi();
  await open();
  await press('Guardar');
  expect(screen.getByText('El nombre de la rutina es obligatorio')).toBeOnTheScreen();
  expect(screen.getByText('Añade al menos un ejercicio a la rutina')).toBeOnTheScreen();
  expect(api.requests).toHaveLength(0);
});

it('crea la rutina con los valores por defecto', async () => {
  const api = fakeApi({ 'POST /routines': { status: 201, body: routine } });
  await open();
  await userEvent.type(nameInput(), ' Empuje ');
  await act(async () => mockPick([exercise(1, 'Press banca'), exercise(2, 'Fondos')]));
  await press('Guardar');
  expect(api.requests[0].body).toEqual({
    name: 'Empuje',
    exercises: [
      { exercise_id: 1, sets: 3, reps: 10, rest_seconds: 120 },
      { exercise_id: 2, sets: 3, reps: 10, rest_seconds: 120 },
    ],
  });
  expect(mockNavigation.goBack).toHaveBeenCalled();
});

it('edita respetando el orden guardado y los cambios de configuración', async () => {
  const api = fakeApi({ 'GET /routines/r1': { body: routine }, 'PUT /routines/r1': { body: routine } });
  await open({ routineId: 'r1' });
  await userEvent.press(await screen.findByText('Press banca'));
  await press('Aumentar series');
  await press('Reducir descanso');
  await press('Aplicar');
  await press('Quitar Fondos');
  await press('Guardar');
  expect(api.sent('PUT /routines/r1')[0].body).toEqual({
    name: 'Empuje',
    exercises: [{ exercise_id: 1, sets: 5, reps: 8, rest_seconds: 105 }],
  });
});

it('muestra en el campo que el nombre está repetido y no sale', async () => {
  fakeApi({
    'GET /routines/r1': { body: routine },
    'PUT /routines/r1': apiError(409, 'ROUTINE_NAME_TAKEN', 'Ya tienes una rutina con ese nombre'),
  });
  await open({ routineId: 'r1' });
  await screen.findByText('Press banca');
  await press('Guardar');
  expect(screen.getByText('Ya tienes una rutina con ese nombre')).toBeOnTheScreen();
  expect(mockNavigation.goBack).not.toHaveBeenCalled();
});

it('solo pide confirmación al salir si hay cambios', async () => {
  fakeApi({ 'GET /routines/r1': { body: routine } });
  await open({ routineId: 'r1' });
  await screen.findByText('Press banca');
  expect(await tryToLeave()).not.toHaveBeenCalled();
  await userEvent.type(nameInput(), ' B');
  expect(await tryToLeave()).toHaveBeenCalled();
});

it('permite reintentar si la rutina no carga', async () => {
  const api = fakeApi({ 'GET /routines/r1': 'offline' });
  await open({ routineId: 'r1' });
  expect(await screen.findByText('No se pudo cargar la rutina para editar.')).toBeOnTheScreen();
  api.on('GET /routines/r1', { body: routine });
  await press(/Reintentar/);
  expect(await screen.findByText('Press banca')).toBeOnTheScreen();
});
