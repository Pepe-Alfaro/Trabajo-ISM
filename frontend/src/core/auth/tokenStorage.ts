import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

import type { AuthUser } from './AuthContext';

const ACCESS_TOKEN_KEY = 'gymtracker.access_token';
const REFRESH_TOKEN_KEY = 'gymtracker.refresh_token';
const USER_KEY = 'gymtracker.user';

const memoryStore = new Map<string, string>();

async function readItem(key: string): Promise<string | null> {
  try {
    return await getItemAsync(key);
  } catch {
    return memoryStore.get(key) ?? null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);
  await setItemAsync(key, value).catch(() => undefined);
}

async function removeItem(key: string): Promise<void> {
  memoryStore.delete(key);
  await deleteItemAsync(key).catch(() => undefined);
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

export async function getStoredUser(): Promise<AuthUser | null> {
  const raw = await readItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export async function saveStoredUser(user: AuthUser): Promise<void> {
  await writeItem(USER_KEY, JSON.stringify(user));
}

export async function clearStoredSession(): Promise<void> {
  await Promise.all([
    removeItem(ACCESS_TOKEN_KEY),
    removeItem(REFRESH_TOKEN_KEY),
    removeItem(USER_KEY),
  ]);
}
