export const isMockMode: boolean = process.env.EXPO_PUBLIC_USE_MOCKS === 'true';

export function mockDelay(ms = 200): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
