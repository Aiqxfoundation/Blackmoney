import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { registerAuthRoutes } from '../serverAuth.ts';
import { markAdvanceAuthVerified } from './verified-advance-auth.ts';

interface AuthStoreRecord {
  users: unknown[];
  accessCodeHash: string | null;
  accessCodes: unknown[];
  sessionSecret?: string | null;
  userHistory?: Record<string, unknown[]>;
  adminTwoFactor: {
    enabled: boolean;
    secretBase32: string | null;
    pendingSecretBase32: string | null;
    verifiedAt: number | null;
    recoveryCodesHashes: string[];
  };
}

function getHistoryUserId(req: IncomingMessage): string | null {
  const authorization = req.headers.authorization;
  let token = typeof authorization === 'string' && authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : '';

  if (!token) {
    const cookieHeader = req.headers.cookie ?? '';
    const sessionCookie = cookieHeader
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith('bm_session='));
    if (sessionCookie) {
      try {
        token = decodeURIComponent(sessionCookie.slice('bm_session='.length));
      } catch {
        token = sessionCookie.slice('bm_session='.length);
      }
    }
  }

  const encodedPayload = token.split('.')[0];
  if (!encodedPayload) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      uid?: unknown;
    };
    return typeof payload.uid === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(payload.uid)
      ? payload.uid
      : null;
  } catch {
    return null;
  }
}

const authStateTable = pgTable('blackmoney_auth_state', {
  id: text('id').primaryKey(),
  store: jsonb('store').$type<AuthStoreRecord>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

const defaultAuthStore: AuthStoreRecord = {
  users: [],
  accessCodeHash: null,
  accessCodes: [],
  adminTwoFactor: {
    enabled: false,
    secretBase32: null,
    pendingSecretBase32: null,
    verifiedAt: null,
    recoveryCodesHashes: [],
  },
};

let pool: Pool;
let db: ReturnType<typeof drizzle>;
try {
  pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  db = drizzle(pool);
} catch {
  console.warn('[AI Studio] Database not connected — using mock');
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d?: { data?: unknown }) => d?.data ?? {},
    update: async (d?: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  pool = {
    query: async () => ({ rows: [] }),
    connect: async () => ({ query: async () => ({ rows: [] }), release: () => {} }),
  } as unknown as Pool;
  db = new Proxy(
    {},
    {
      get: (_, prop) => (prop === 'query' ? new Proxy({}, { get: () => noOp }) : async () => []),
    }
  ) as ReturnType<typeof drizzle>;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  res.end(payload);
}

export async function handleAuthRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (!process.env.DATABASE_URL) {
    sendJson(res, 503, { error: 'Authentication storage is not configured.' });
    return;
  }

  const requestPath = new URL(req.url ?? '/', 'http://vercel.local').pathname;
  const historyUserId = /^\/api\/user\/history(?:\/|$)/.test(requestPath)
    ? getHistoryUserId(req)
    : null;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blackmoney-auth-'));
  let responseBody: unknown;
  let responseStatus = 200;
  let responseSetCookie: number | string | string[] | undefined;
  let responseCaptured = false;
  let captureResponse!: () => void;
  const responseReady = new Promise<void>((resolve) => {
    captureResponse = resolve;
  });

  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(authStateTable)
        .values({ id: 'primary', store: defaultAuthStore })
        .onConflictDoNothing();

      const [authState] = await tx
        .select({ store: authStateTable.store })
        .from(authStateTable)
        .where(eq(authStateTable.id, 'primary'))
        .for('update');

      if (!authState) {
        throw new Error('Auth state row is unavailable.');
      }

      const dataDir = path.join(workDir, '.data');
      const storePath = path.join(dataDir, 'auth-store.json');
      fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
      fs.writeFileSync(storePath, JSON.stringify(authState.store), {
        encoding: 'utf8',
        mode: 0o600,
      });

      const historyDir = path.join(dataDir, 'user-history');
      if (historyUserId) {
        fs.mkdirSync(historyDir, { recursive: true, mode: 0o700 });
        const persistedRecords = authState.store.userHistory?.[historyUserId] ?? [];
        fs.writeFileSync(
          path.join(historyDir, `${historyUserId}.json`),
          JSON.stringify(persistedRecords),
          { encoding: 'utf8', mode: 0o600 }
        );
      }

      const app = express();
      app.set('trust proxy', 1);
      app.use(express.json({ limit: '1mb' }));
      app.use((_req, response, next) => {
        response.json = ((body: unknown) => {
          if (!responseCaptured) {
            responseCaptured = true;
            responseBody = body;
            responseStatus = response.statusCode;
            responseSetCookie = response.getHeader('set-cookie');
            captureResponse();
          }
          return response;
        }) as Response['json'];
        response.once('close', () => {
          if (!responseCaptured && response.headersSent) {
            responseCaptured = true;
            responseBody = { error: 'The authentication response was interrupted.' };
            responseStatus = response.statusCode || 500;
            captureResponse();
          }
        });
        next();
      });

      registerAuthRoutes(app, workDir);
      app.use('/api', (_req, response) => {
        response.status(404).json({ error: 'API endpoint not found.' });
      });
      app.use((error: unknown, _req: Request, response: Response, _next: NextFunction) => {
        if (!responseCaptured) {
          response.status(500).json({ error: 'Authentication request failed.' });
        }
        void error;
      });

      app(req as Request, res as Response);
      await responseReady;

      const nextStore = JSON.parse(fs.readFileSync(storePath, 'utf8')) as AuthStoreRecord;
      nextStore.userHistory = { ...(authState.store.userHistory ?? {}) };
      if (historyUserId && responseStatus < 400) {
        const historyPath = path.join(workDir, '.data', 'user-history', `${historyUserId}.json`);
        let records: unknown[] = [];
        try {
          const parsedHistory = JSON.parse(fs.readFileSync(historyPath, 'utf8')) as unknown;
          if (Array.isArray(parsedHistory)) records = parsedHistory.slice(0, 250);
        } catch {
          records = [];
        }
        nextStore.userHistory[historyUserId] = records;
      }
      await tx
        .update(authStateTable)
        .set({ store: nextStore, updatedAt: new Date() })
        .where(eq(authStateTable.id, 'primary'));
    });

    if (responseSetCookie !== undefined) {
      res.setHeader(
        'Set-Cookie',
        Array.isArray(responseSetCookie) ? responseSetCookie : String(responseSetCookie)
      );
    }
    sendJson(res, responseStatus, responseBody);
  } catch (error) {
    console.error('[auth-api] Request failed:', error instanceof Error ? error.message : 'Unknown error');
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Authentication service is temporarily unavailable.' });
    }
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export async function handleAdvanceScannerRequest(
  req: IncomingMessage,
  res: ServerResponse,
  runScanner: () => void
): Promise<void> {
  if (!process.env.DATABASE_URL) {
    sendJson(res, 503, { error: 'Authentication storage is not configured.' });
    return;
  }

  let workDir = '';
  try {
    const [authState] = await db
      .select({ store: authStateTable.store })
      .from(authStateTable)
      .where(eq(authStateTable.id, 'primary'));

    if (!authState) {
      sendJson(res, 401, { error: 'Authentication required. Please sign in with Advance access.' });
      return;
    }

    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blackmoney-scanner-'));
    const dataDir = path.join(workDir, '.data');
    const storePath = path.join(dataDir, 'auth-store.json');
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(storePath, JSON.stringify(authState.store), {
      encoding: 'utf8',
      mode: 0o600,
    });

    const authApp = express();
    authApp.use(express.json({ limit: '1mb' }));
    const authGuards = registerAuthRoutes(authApp, workDir);
    authApp.get(
      '/api/market/scanner/15m-pool',
      authGuards.requireAdvanceAuth,
      (authorizedReq) => {
        markAdvanceAuthVerified(authorizedReq);
        runScanner();
      }
    );
    authApp.use('/api', (_request, response) => {
      response.status(404).json({ error: 'API endpoint not found.' });
    });

    const responseComplete = new Promise<void>((resolve) => {
      res.once('finish', resolve);
      res.once('close', resolve);
    });
    authApp(req as Request, res as Response);
    await responseComplete;
  } catch (error) {
    console.error('[scanner-api] Request failed:', error instanceof Error ? error.message : 'Unknown error');
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Scanner service is temporarily unavailable.' });
    }
  } finally {
    if (workDir) fs.rmSync(workDir, { recursive: true, force: true });
  }
}
