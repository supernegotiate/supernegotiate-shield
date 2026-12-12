import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 40000,
    env: {
      SHIELD_TEST_HOOKS: '1',
      LOG_LEVEL: 'silent',
    },
  },
})
