import * as Location from 'expo-location';

import { getCurrentLocationCoords, requestLocationPermission } from '../location';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));

const location = jest.mocked(Location);
const position = (latitude: number) =>
  ({ coords: { latitude, longitude: -4.77 } }) as Location.LocationObject;
const permission = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain }) as Location.LocationPermissionResponse;

beforeEach(() => {
  location.getForegroundPermissionsAsync.mockResolvedValue(permission(true));
  location.hasServicesEnabledAsync.mockResolvedValue(true);
  location.getLastKnownPositionAsync.mockResolvedValue(null);
});

afterEach(() => {
  jest.useRealTimers();
});

it('solo vuelve a pedir permiso si el sistema lo permite', async () => {
  location.getForegroundPermissionsAsync.mockResolvedValue(permission(false, false));
  await expect(requestLocationPermission()).resolves.toBe(false);
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

  location.getForegroundPermissionsAsync.mockResolvedValue(permission(false));
  location.requestForegroundPermissionsAsync.mockResolvedValue(permission(true));
  await expect(requestLocationPermission()).resolves.toBe(true);
});

it('distingue la falta de permiso del GPS apagado', async () => {
  location.hasServicesEnabledAsync.mockResolvedValue(false);
  await expect(getCurrentLocationCoords()).rejects.toMatchObject({ code: 'services' });
  location.getForegroundPermissionsAsync.mockResolvedValue(permission(false));
  await expect(getCurrentLocationCoords()).rejects.toMatchObject({ code: 'permission' });
});

it('usa la última posición conocida si el GPS tarda más de 10 segundos', async () => {
  jest.useFakeTimers();
  location.getCurrentPositionAsync.mockReturnValue(new Promise(() => undefined));
  location.getLastKnownPositionAsync.mockResolvedValue(position(37.1));
  const result = getCurrentLocationCoords();
  await jest.advanceTimersByTimeAsync(10_000);
  await expect(result).resolves.toEqual({ lat: 37.1, lon: -4.77 });
});

it('falla si no hay ninguna posición', async () => {
  location.getCurrentPositionAsync.mockRejectedValue(new Error('sin señal'));
  await expect(getCurrentLocationCoords()).rejects.toMatchObject({ code: 'unavailable' });
});

it('reutiliza una posición reciente solo cuando se le permite', async () => {
  location.getCurrentPositionAsync.mockResolvedValue(position(37.88));
  await getCurrentLocationCoords();
  await getCurrentLocationCoords({ allowCached: true });
  expect(location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  await getCurrentLocationCoords();
  expect(location.getCurrentPositionAsync).toHaveBeenCalledTimes(2);
});
