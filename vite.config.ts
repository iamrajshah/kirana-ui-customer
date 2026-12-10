import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { validateProductionApiBaseUrl } from './scripts/validate-release-config.mjs';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  if (mode === 'production') {
    const environment = loadEnv(mode, process.cwd(), '');
    validateProductionApiBaseUrl(environment.VITE_API_BASE_URL);
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
        '@app': path.resolve(import.meta.dirname, './src/app'),
        '@features': path.resolve(import.meta.dirname, './src/features'),
        '@components': path.resolve(import.meta.dirname, './src/components'),
        '@services': path.resolve(import.meta.dirname, './src/services'),
        '@store': path.resolve(import.meta.dirname, './src/store'),
        '@utils': path.resolve(import.meta.dirname, './src/utils'),
        '@theme': path.resolve(import.meta.dirname, './src/theme'),
        '@assets': path.resolve(import.meta.dirname, './src/assets'),
      },
    },
    test: {
      coverage: {
        provider: 'v8',
        reportOnFailure: true,
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['**/*.d.ts', '**/*.test.{ts,tsx}'],
        reporter: ['text-summary', 'json-summary', 'lcov', 'json'],
        thresholds: { statements: 90, lines: 90, functions: 90, branches: 90 },
      },
    },
    server: {
      port: 3001,
    },
  };
});
