import { render, screen, userEvent } from '@testing-library/react-native';

import { ToastProvider } from '@/core/components';
import { apiError, fakeApi } from '@/testing/fakeApi';

import { ChangePasswordScreen } from '../screens/ChangePasswordScreen';
import { DeleteAccountScreen } from '../screens/DeleteAccountScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';

const mockNavigation = { goBack: jest.fn() };
const mockAuth = {
  user: {
    id: 'u1',
    username: 'jorge_m',
    email: 'jorge@uco.es',
    display_name: 'Jorge',
    height_cm: 180,
    weight_kg: 75.5,
  },
  setUser: jest.fn(),
  clearSession: jest.fn(),
};

jest.mock('@/core/auth', () => ({ useAuth: () => mockAuth }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation }));
jest.mock('@/features/auth', () => jest.requireActual('@/features/auth/validation'));
jest.mock('../components/AvatarEditor', () => ({ AvatarEditor: () => null }));

const press = (name: string | RegExp) => userEvent.press(screen.getByRole('button', { name }));
const open = (element: React.JSX.Element) => render(<ToastProvider>{element}</ToastProvider>);

async function replace(current: string, next: string) {
  const input = screen.getByDisplayValue(current);
  await userEvent.clear(input);
  if (next) await userEvent.type(input, next);
}

describe('editar perfil', () => {
  it('acepta coma decimal y deja vacíos los campos opcionales', async () => {
    const updated = { ...mockAuth.user, weight_kg: 80.25 };
    const api = fakeApi({ 'PATCH /users/me': { body: updated } });
    await open(<EditProfileScreen />);
    await replace('75.5', '80,25');
    await replace('180', '');
    await replace('Jorge', '');
    await press(/Guardar/);
    expect(api.requests[0].body).toEqual({
      username: 'jorge_m',
      email: 'jorge@uco.es',
      display_name: null,
      height_cm: null,
      weight_kg: 80.25,
    });
    expect(mockAuth.setUser).toHaveBeenCalledWith(updated);
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it('no envía alturas ni pesos imposibles', async () => {
    const api = fakeApi();
    await open(<EditProfileScreen />);
    await replace('180', '300');
    await replace('75.5', '0');
    await press(/Guardar/);
    expect(screen.getByText(/entre 50 y 260 cm/)).toBeOnTheScreen();
    expect(screen.getByText(/peso válido mayor que 0/)).toBeOnTheScreen();
    expect(api.requests).toHaveLength(0);
  });
});

describe('cambiar contraseña', () => {
  async function fill(current: string, next: string, confirm: string) {
    await open(<ChangePasswordScreen />);
    const [currentInput, nextInput, confirmInput] = screen.getAllByDisplayValue('');
    await userEvent.type(currentInput, current);
    await userEvent.type(nextInput, next);
    await userEvent.type(confirmInput, confirm);
    await press('Actualizar contraseña');
  }

  it('valida antes de enviar', async () => {
    const api = fakeApi();
    await fill('Sentadilla123', 'corta1', 'otra');
    expect(screen.getByText(/entre 8 y 128/)).toBeOnTheScreen();
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeOnTheScreen();
    expect(api.requests).toHaveLength(0);
  });

  it('avisa si la contraseña actual no es correcta', async () => {
    fakeApi({ 'PUT /users/me/password': apiError(403, 'WRONG_PASSWORD') });
    await fill('Incorrecta1', 'PesoMuerto456', 'PesoMuerto456');
    expect(screen.getByText('Contraseña incorrecta')).toBeOnTheScreen();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it('la cambia y vuelve atrás', async () => {
    const api = fakeApi({ 'PUT /users/me/password': { status: 204 } });
    await fill('Sentadilla123', 'PesoMuerto456', 'PesoMuerto456');
    expect(api.requests[0].body).toEqual({
      current_password: 'Sentadilla123',
      new_password: 'PesoMuerto456',
    });
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });
});

describe('eliminar cuenta', () => {
  it('pide la contraseña y una segunda confirmación', async () => {
    const api = fakeApi({ 'DELETE /users/me': { status: 204 } });
    await open(<DeleteAccountScreen />);
    await press('Eliminar cuenta');
    expect(screen.getByText('Introduce tu contraseña para confirmar.')).toBeOnTheScreen();
    await userEvent.type(screen.getByPlaceholderText('Tu contraseña actual'), 'Sentadilla123');
    await press('Eliminar cuenta');
    expect(api.requests).toHaveLength(0);
    await press('Sí, eliminar');
    expect(api.requests[0].body).toEqual({ password: 'Sentadilla123' });
    expect(mockAuth.clearSession).toHaveBeenCalled();
  });

  it('no cierra la sesión si la contraseña es incorrecta', async () => {
    fakeApi({ 'DELETE /users/me': apiError(403, 'WRONG_PASSWORD') });
    await open(<DeleteAccountScreen />);
    await userEvent.type(screen.getByPlaceholderText('Tu contraseña actual'), 'Incorrecta1');
    await press('Eliminar cuenta');
    await press('Sí, eliminar');
    expect(screen.getByText('Contraseña incorrecta')).toBeOnTheScreen();
    expect(mockAuth.clearSession).not.toHaveBeenCalled();
  });
});
