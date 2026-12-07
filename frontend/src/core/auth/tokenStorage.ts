type SecureStoreModule = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

const SECURE_STORE_PKG = 'expo-secure-store';
const ACCESS_TOKEN_KEY = 'gymtracker.access_token';
const REFRESH_TOKEN_KEY = 'gymtracker.refresh_token';

const memoryStore = new Map<string, string>();
let cachedModule: SecureStoreModule | null | undefined;

async function getSecureStore(): Promise<SecureStoreModule | null> {
  if (cachedModule !== undefined) {
    return cachedModule;
  }
  try {
    const loaded = (await import(SECURE_STORE_PKG)) as Partial<SecureStoreModule>;
    if (
      typeof loaded.getItemAsync === 'function' &&
      typeof loaded.setItemAsync === 'function' &&
      typeof loaded.deleteItemAsync === 'function'
    ) {
      cachedModule = {
        getItemAsync: loaded.getItemAsync,
        setItemAsync: loaded.setItemAsync,
        deleteItemAsync: loaded.deleteItemAsync,
      };
      return cachedModule;
    }
  } catch {
    // expo-secure-store aún no instalado o plataforma sin soporte nativo
  }
  cachedModule = null;
  return null;
}

async function readItem(key: string): Promise<string | null> {
  const store = await getSecureStore();
  if (store) {
    try {
      return await store.getItemAsync(key);
    } catch {
      return memoryStore.get(key) ?? null;
    }
  }
  return memoryStore.get(key) ?? null;
}

async function writeItem(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);
  const store = await getSecureStore();
  if (store) {
    try {
      await store.setItemAsync(key, value);
    } catch {
      // Mantiene copia en memoria si falla en entornos web/test
    }
  }
}

async function removeItem(key: string): Promise<void> {
  memoryStore.delete(key);
  const store = await getSecureStore();
  if (store) {
    try {
      await store.deleteItemAsync(key);
    } catch {
      // Ignora fallo si la clave no existe
    }
  }
}

export async function getStoredTokens(): Promise<{
  accessToken: string | null;
  refreshToken: string | null;
}> {
  const [accessToken, refreshToken] = await Promise.all([
    readItem(ACCESS_TOKEN_KEY),
    readItem(REFRESH_TOKEN_KEY),
  ]);
  return { accessToken, refreshToken };
}

export async function saveStoredTokens(
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  await Promise.all([
    writeItem(ACCESS_TOKEN_KEY, accessToken),
    writeItem(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function clearStoredTokens(): Promise<void> {
  await Promise.all([
    removeItem(ACCESS_TOKEN_KEY),
    removeItem(REFRESH_TOKEN_KEY),
  ]);
}
