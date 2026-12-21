import 'dotenv/config';
import express, { type RequestHandler } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app } from './server.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  const eqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqArg) {
    const cliPort = Number(eqArg.slice('--port='.length));
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  if (Number.isInteger(defaultAppPort) && defaultAppPort > 0) return defaultAppPort;
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) return envPort;
  return 3000;
}

async function startServer(): Promise<void> {
  const port = resolveListenPort();
  let viteMiddleware: RequestHandler | null = null;
  let viteInitError: Error | null = null;
  let viteReadyPromise: Promise<void> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    viteReadyPromise = import('vite')
      .then(({ createServer }) =>
        createServer({
          server: { middlewareMode: true, hmr: false },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares as unknown as RequestHandler;
      })
      .catch((error: unknown) => {
        viteInitError = error instanceof Error ? error : new Error(String(error));
        console.error('Vite middleware initialization failed:', viteInitError);
      });

    app.use((req, res, next) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      if (viteInitError) {
        next(viteInitError);
        return;
      }
      void viteReadyPromise?.then(() => {
        if (viteMiddleware) viteMiddleware(req, res, next);
        else if (viteInitError) next(viteInitError);
        else next();
      });
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtml)) {
        res.status(503).send('Application build missing.');
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  await new Promise<void>((resolve, reject) => {
    const server = app.listen(port, '0.0.0.0', () => {
      console.log(`EthicX Analysis server listening on http://0.0.0.0:${port}`);
      resolve();
    });
    server.on('error', reject);
  });

  if (viteReadyPromise) {
    await viteReadyPromise;
    if (viteInitError) throw viteInitError;
  }
}

startServer().catch((error: unknown) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
