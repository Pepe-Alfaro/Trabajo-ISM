import { act, render, screen, userEvent } from '@testing-library/react-native';

import { apiError, fakeApi } from '@/testing/fakeApi';

import { ExercisePicker } from '..';

const back = { id: 2, name: 'Espalda' };
const catalog = {
  id: 1,
  name: 'Remo con barra',
  muscle_group: back,
  equipment: 'barra',
  is_bodyweight: false,
  is_custom: false,
};
const mine = { ...catalog, id: 90, name: 'Remo en anilla', equipment: 'polea', is_custom: true };

const onConfirm = jest.fn();
const onCancel = jest.fn();
let user: ReturnType<typeof userEvent.setup>;
const press = (name: string) => user.press(screen.getByRole('button', { name }));

async function open() {
  const api = fakeApi({
    'GET /muscle-groups': { body: [{ id: 1, name: 'Pecho' }, back] },
    'GET /exercises': { body: { items: [catalog], total: 1 } },
    'POST /exercises': { status: 201, body: mine },
  });
  await render(<ExercisePicker visible onConfirm={onConfirm} onCancel={onCancel} />);
  await act(async () => void jest.advanceTimersByTime(500));
  return api;
}

beforeEach(() => {
  jest.useFakeTimers();
  user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
});
afterEach(() => jest.useRealTimers());

it('crea un ejercicio propio y lo deja marcado para la rutina', async () => {
  const api = await open();
  await press('Crear ejercicio personalizado');
  await user.type(screen.getByPlaceholderText('Ej. Remo en anilla'), ' Remo en anilla ');
  await user.press(screen.getByRole('radio', { name: 'Espalda' }));
  await user.press(screen.getByRole('radio', { name: 'Polea' }));
  await press('Guardar ejercicio');

  expect(api.sent('POST /exercises')[0].body).toEqual({
    name: 'Remo en anilla',
    muscle_group_id: 2,
    equipment: 'polea',
  });
  expect(screen.getByText('Tuyo · Polea · Espalda')).toBeOnTheScreen();
  await press('Añadir 1 ejercicio');
  expect(onConfirm).toHaveBeenCalledWith([mine]);
});

it('pide el nombre y el músculo', async () => {
  const api = await open();
  await press('Crear ejercicio personalizado');
  await press('Guardar ejercicio');
  expect(screen.getByText('Escribe un nombre de al menos 2 letras')).toBeOnTheScreen();
  expect(screen.getByText('Elige qué músculo trabaja')).toBeOnTheScreen();
  expect(api.sent('POST /exercises')).toHaveLength(0);
});

it('aprovecha lo buscado y avisa si el nombre ya existe', async () => {
  const api = await open();
  api.on('POST /exercises', {
    status: 409,
    body: {
      error: {
        code: 'EXERCISE_NAME_TAKEN',
        message: 'Ya existe un ejercicio con ese nombre',
        field: 'name',
      },
    },
  });
  await user.type(screen.getByPlaceholderText('Buscar ejercicio'), 'Remo');
  await press('Crear ejercicio personalizado');
  expect(screen.getByDisplayValue('Remo')).toBeOnTheScreen();
  await user.press(screen.getByRole('radio', { name: 'Espalda' }));
  await press('Guardar ejercicio');
  expect(screen.getByText('Ya existe un ejercicio con ese nombre')).toBeOnTheScreen();
});

it('sin conexión muestra el error y no pierde lo escrito', async () => {
  const api = await open();
  api.on('POST /exercises', apiError(503, 'DOWN', 'Servidor no disponible'));
  await press('Crear ejercicio personalizado');
  await user.type(screen.getByPlaceholderText('Ej. Remo en anilla'), 'Remo en anilla');
  await user.press(screen.getByRole('radio', { name: 'Espalda' }));
  await press('Guardar ejercicio');
  expect(screen.getByText('Servidor no disponible')).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Remo en anilla')).toBeOnTheScreen();
  await press('Volver');
  expect(onCancel).not.toHaveBeenCalled();
  expect(screen.getByText('Remo con barra')).toBeOnTheScreen();
});
