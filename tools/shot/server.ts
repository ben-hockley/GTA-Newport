/** Serves a copy of the repository to the tools, separately from `npm run dev`. */
import path from 'node:path';
import { createServer } from 'vite';

export interface Site {
  url: string;
  close(): Promise<void>;
}

/** `repo` is where `node_modules` really is, if `root` only links to it. */
export async function serve(root: string, repo = root): Promise<Site> {
  const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.ts'),
    // Its own cache, because two servers must not write to the same one.
    cacheDir: root === repo ? path.join(root, 'node_modules/.vite-shot') : path.join(root, '.vite'),
    // A mistyped --page must fail instead of opening the game.
    appType: 'mpa',
    logLevel: 'error',
    server: {
      host: '127.0.0.1',
      port: 5273,
      strictPort: false,
      // Editing a file while a shot is being taken must not reload the page.
      hmr: false,
      watch: null,
      fs: { allow: [root, repo] },
    },
    // Finds every dependency before the first page opens. A late find would reload the page.
    optimizeDeps: { entries: ['index.html', 'src/**/*.ts', 'src/**/*.html', 'tools/shot/scene/*.ts'] },
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('The dev server has no address');
  return { url, close: () => server.close() };
}
