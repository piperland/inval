import { defineConfig } from 'vitest/config'

// Run the same public API tests on Node as on Bun, with V8 branch coverage.
export default defineConfig({
  resolve: { alias: { 'bun:test': 'vitest' } },
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/core.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      thresholds: { statements: 90 },
    },
  },
})
