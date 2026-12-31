import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    exclude: [...configDefaults.exclude, '**/.worktrees/**', 'eslint-rules/**'],
    setupFiles: ['./src/setupTests.ts'],
    coverage: {
      reporter: ['text', 'html', 'lcov'],
      // Without this, only the files that some test loads are counted
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/__tests__/**',
        'src/**/__fixtures__/**',
        'src/commons/mocks/**',
        'src/features/game/**',
        'src/setupTests.ts',
        'src/**/*.d.ts',
      ],
      // A run with higher coverage raises these itself: commit the change. Lowering one needs a
      // reason that a reviewer accepts.
      thresholds: {
        autoUpdate: percent => Math.floor(percent * 10) / 10,
        lines: 52.1,
        statements: 52,
        functions: 49.1,
        branches: 45.2,
      },
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
});
