import * as Location from 'expo-location';

import { USE_MOCKS } from '@/core/api';

export type LocationCoords = {
  lat: number;
  lon: number;
};

export type LocationErrorCode = 'permission' | 'services' | 'unavailable';

export class LocationError extends Error {
  code: LocationErrorCode;

  constructor(code: LocationErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const MOCK_COORDS: LocationCoords = { lat: 37.8882, lon: -4.7794 };
const FRESH_TIMEOUT_MS = 10_000;
const LAST_KNOWN_MAX_AGE_MS = 2 * 60_000;
const LAST_KNOWN_REQUIRED_ACCURACY_M = 200;

let lastCoords: { coords: LocationCoords; at: number } | null = null;

export function isLocationError(err: unknown): err is LocationError {
  return err instanceof LocationError;
}

export async function requestLocationPermission(): Promise<boolean> {
  if (USE_MOCKS) return true;
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const result = await Location.requestForegroundPermissionsAsync();
    return result.granted;
  } catch {
    return false;
  }
}

function remember(position: Location.LocationObject): LocationCoords {
  const coords = { lat: position.coords.latitude, lon: position.coords.longitude };
  lastCoords = { coords, at: Date.now() };
  return coords;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function getCurrentLocationCoords(
  options: { allowCached?: boolean } = {},
): Promise<LocationCoords> {
  if (USE_MOCKS) return { ...MOCK_COORDS };

  if (options.allowCached && lastCoords && Date.now() - lastCoords.at < 20_000) {
    return { ...lastCoords.coords };
  }

  const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
  if (!permission?.granted) {
    throw new LocationError(
      'permission',
      'Activa el permiso de ubicación para poder mostrarte a gente cercana.',
    );
  }

  const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
  if (!servicesEnabled) {
    throw new LocationError('services', 'Activa la ubicación del móvil para entrenar acompañado.');
  }

  const fresh = await withTimeout(
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    FRESH_TIMEOUT_MS,
  ).catch(() => null);
  if (fresh) return remember(fresh);

  const lastKnown = await Location.getLastKnownPositionAsync({
    maxAge: LAST_KNOWN_MAX_AGE_MS,
    requiredAccuracy: LAST_KNOWN_REQUIRED_ACCURACY_M,
  }).catch(() => null);
  if (lastKnown) return remember(lastKnown);

  throw new LocationError(
    'unavailable',
    'No hemos podido obtener tu ubicación. Prueba de nuevo en unos segundos.',
  );
}
