import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { pwaPlugin, SW_ENTRY, SW_FILE } from './pwa-plugin.ts';

export default defineConfig({
  plugins: [react(), pwaPlugin()],
  build: {
    rollupOptions: {
      // The game page, and the service worker at the root of the site so it may serve all of it (PBI-46)
      input: { index: resolve(import.meta.dirname, 'index.html'), sw: SW_ENTRY },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? SW_FILE : 'assets/[name]-[hash].js'),
      },
    },
  },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
