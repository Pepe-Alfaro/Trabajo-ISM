import { render, screen, userEvent } from '@testing-library/react-native';

import { RegisterScreen } from '../screens/RegisterScreen';

const mockRegister = jest.fn();

jest.mock('@/core/auth', () => ({ useAuth: () => ({ register: mockRegister }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}) }));

const submit = () => userEvent.press(screen.getByTestId('register-submit'));

async function fill(confirm = 'Sentadilla123') {
  await userEvent.type(screen.getByTestId('register-username'), 'jorge_m');
  await userEvent.type(screen.getByTestId('register-email'), ' jorge@uco.es');
  await userEvent.type(screen.getByTestId('register-password'), 'Sentadilla123');
  await userEvent.type(screen.getByTestId('register-confirm-password'), confirm);
}

beforeEach(async () => {
  mockRegister.mockReset();
  await render(<RegisterScreen />);
});

it('no registra sin aceptar la privacidad ni con contraseñas distintas', async () => {
  await fill('Otra12345');
  await submit();
  expect(screen.getByText('Las contraseñas no coinciden')).toBeOnTheScreen();
  expect(screen.getByText('Acepta la política de privacidad para continuar')).toBeOnTheScreen();
  expect(mockRegister).not.toHaveBeenCalled();
});

it('envía los datos limpios al completar el formulario', async () => {
  await fill();
  await userEvent.press(screen.getByTestId('register-privacy-checkbox'));
  await submit();
  expect(mockRegister).toHaveBeenCalledWith({
    username: 'jorge_m',
    email: 'jorge@uco.es',
    password: 'Sentadilla123',
    accept_privacy: true,
  });
});

it('muestra en pantalla que el usuario ya existe', async () => {
  mockRegister.mockRejectedValue({
    status: 409,
    code: 'USERNAME_TAKEN',
    message: 'Ese nombre de usuario ya existe',
    field: 'username',
  });
  await fill();
  await userEvent.press(screen.getByTestId('register-privacy-checkbox'));
  await submit();
  expect(screen.getByText('Ese nombre de usuario ya existe')).toBeOnTheScreen();
});
