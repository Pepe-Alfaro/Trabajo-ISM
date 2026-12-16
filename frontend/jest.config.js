module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/src/**/__tests__/**/*.test.{ts,tsx}'],
  clearMocks: true,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/testing/**',
    '!src/**/__tests__/**',
    '!src/**/mocks.ts',
    '!src/**/types.ts',
    '!src/**/index.ts',
  ],
};
