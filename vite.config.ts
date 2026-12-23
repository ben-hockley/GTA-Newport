import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    // Fail if the port is taken, so the address in README.md is always right.
    port: 5173,
    strictPort: true,
  },
  build: {
    // Matches the only supported browsers: desktop Chrome and Edge with WebGPU.
    target: 'chrome120',
    // three.js alone passes Vite's default 500 kB warning.
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
