import { defineConfig } from 'vitest/config';
export default defineConfig({ test: {
  environment: 'node', testTimeout: 15000,
  coverage: {
    provider: 'v8',
    include: ['src/**/*.ts'],
    exclude: ['src/**/*.test.ts', 'src/**/*.spec.ts', 'src/**/*.d.ts'],
    reporter: ['text-summary', 'html', 'lcov', 'json-summary'],
    reportsDirectory: 'coverage',
  },
} });
