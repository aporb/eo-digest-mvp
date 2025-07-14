/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/lib'],
  testMatch: [
    '**/__tests__/**/*.test.ts',
    '**/?(*.)+(spec|test).ts'
  ],
  transform: {
    '^.+\\.ts$': 'ts-jest'
  },
  collectCoverageFrom: [
    'lib/**/*.ts',
    '!lib/**/*.d.ts',
    '!lib/**/types.ts',
    '!lib/**/__tests__/**',
    '!lib/**/testing/**'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  setupFilesAfterEnv: ['<rootDir>/lib/testing/jest.setup.ts'],
  testTimeout: 60000, // 60 seconds for integration tests
  maxWorkers: 4,
  verbose: true,
  bail: false,
  forceExit: true,
  detectOpenHandles: true,
  moduleNameMapping: {
    '^@/(.*)$': '<rootDir>/$1'
  }
}