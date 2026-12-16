import { render, screen, userEvent } from '@testing-library/react-native';

import { LoginScreen } from '../screens/LoginScreen';

const mockLogin = jest.fn();
const mockNavigation = { goBack: jest.fn(), replace: jest.fn() };

jest.mock('@/core/auth', () => ({ useAuth: () => ({ login: mockLogin }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation }));

const submit = () => userEvent.press(screen.getByTestId('login-submit'));

async function fill(identifier: string, password: string) {
  await userEvent.type(screen.getByTestId('login-identifier'), identifier);
  await userEvent.type(screen.getByTestId('login-password'), password);
}

beforeEach(async () => {
  mockLogin.mockReset();
  await render(<LoginScreen />);
});

it('pide los datos antes de llamar al servidor', async () => {
  await submit();
  expect(screen.getByText('Introduce tu email o nombre de usuario.')).toBeOnTheScreen();
  expect(screen.getByText('Introduce tu contraseña.')).toBeOnTheScreen();
  expect(mockLogin).not.toHaveBeenCalled();
});

it('quita los espacios del usuario pero no toca la contraseña', async () => {
  await fill(' jorge_m ', ' clave 1 ');
  await submit();
  expect(mockLogin).toHaveBeenCalledWith({ identifier: 'jorge_m', password: ' clave 1 ' });
});

it('avisa de credenciales incorrectas y limpia el aviso al corregir', async () => {
  mockLogin.mockRejectedValue({ status: 401, code: 'INVALID_CREDENTIALS', message: 'x' });
  await fill('jorge_m', 'Incorrecta1');
  await submit();
  expect(screen.getByText(/Email o contraseña incorrectos/)).toBeOnTheScreen();
  await userEvent.type(screen.getByTestId('login-password'), '2');
  expect(screen.queryByText(/Email o contraseña incorrectos/)).toBeNull();
});

it('muestra el mensaje del servidor en otros errores', async () => {
  mockLogin.mockRejectedValue({ status: 0, code: 'NETWORK_ERROR', message: 'Sin conexión' });
  await fill('jorge_m', 'Sentadilla123');
  await submit();
  expect(screen.getByText('Sin conexión')).toBeOnTheScreen();
});
