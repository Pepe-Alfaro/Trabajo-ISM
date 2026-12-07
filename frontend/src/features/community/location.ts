import { USE_MOCKS } from '@/core/api';

type LocationCoords = {
  lat: number;
  lon: number;
};

type ExpoLocationModule = {
  requestForegroundPermissionsAsync: () => Promise<{ status: string }>;
  getCurrentPositionAsync: (options?: {
    accuracy?: number;
  }) => Promise<{ coords: { latitude: number; longitude: number } }>;
  Accuracy?: { Balanced?: number };
};

const LOCATION_PKG = 'expo-location';
const MOCK_COORDS: LocationCoords = { lat: 37.8882, lon: -4.7794 };

let cachedLocationModule: ExpoLocationModule | null | undefined;

async function getLocationModule(): Promise<ExpoLocationModule | null> {
  if (cachedLocationModule !== undefined) {
    return cachedLocationModule;
  }
  try {
    const loaded = (await import(LOCATION_PKG)) as Partial<ExpoLocationModule>;
    if (
      typeof loaded.requestForegroundPermissionsAsync === 'function' &&
      typeof loaded.getCurrentPositionAsync === 'function'
    ) {
      cachedLocationModule = {
        requestForegroundPermissionsAsync: loaded.requestForegroundPermissionsAsync,
        getCurrentPositionAsync: loaded.getCurrentPositionAsync,
        Accuracy: loaded.Accuracy,
      };
      return cachedLocationModule;
    }
  } catch {
    // expo-location aún no instalado
  }
  cachedLocationModule = null;
  return null;
}

export async function requestLocationPermission(): Promise<boolean> {
  if (USE_MOCKS) {
    return true;
  }
  const mod = await getLocationModule();
  if (!mod) {
    return true;
  }
  try {
    const result = await mod.requestForegroundPermissionsAsync();
    return result.status === 'granted';
  } catch {
    return false;
  }
}

export async function getCurrentLocationCoords(): Promise<LocationCoords> {
  if (USE_MOCKS) {
    return { ...MOCK_COORDS };
  }
  const mod = await getLocationModule();
  if (!mod) {
    return { ...MOCK_COORDS };
  }
  const pos = await mod.getCurrentPositionAsync({
    accuracy: mod.Accuracy?.Balanced,
  });
  return {
    lat: pos.coords.latitude,
    lon: pos.coords.longitude,
  };
}
