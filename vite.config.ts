import { existsSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Serves `src/dev/<name>/index.html` at `/dev/<name>`. Only in `npm run dev`; builds leave these pages out. */
const devPages: Plugin = {
  name: 'dev-pages',
  configureServer({ middlewares }) {
    middlewares.use((request, _response, next) => {
      const [, name, search = ''] = /^\/dev\/([\w-]+)\/?(\?.*)?$/.exec(request.url ?? '') ?? [];
      const page = `/src/dev/${name ?? ''}/index.html`;
      if (name && existsSync(`${import.meta.dirname}${page}`)) request.url = page + search;
      next();
    });
  },
};

export default defineConfig({
  plugins: [devPages],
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
