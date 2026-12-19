import type { Request, Response } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from '../server.ts';
import { handleAdvanceScannerRequest, handleAuthRequest } from '../serverless/auth-handler.ts';

const ROUTE_QUERY_KEY = '__v0_route';
const SCANNER_PATH = '/api/market/scanner/15m-pool';

export const config = {
  api: { bodyParser: false },
  maxDuration: 60,
};

function resolveRequestUrl(req: IncomingMessage): string {
  const requestUrl = new URL(req.url ?? '/api', 'http://vercel.local');
  if (requestUrl.pathname !== '/api' && requestUrl.pathname !== '/api/') {
    return `${requestUrl.pathname}${requestUrl.search}`;
  }

  const route = requestUrl.searchParams.get(ROUTE_QUERY_KEY);
  if (!route) return '/api';

  requestUrl.searchParams.delete(ROUTE_QUERY_KEY);
  const query = requestUrl.searchParams.toString();
  return `/api/${route.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  req.url = resolveRequestUrl(req);
  const pathname = new URL(req.url, 'http://vercel.local').pathname;

  if (/^\/api\/(auth|admin|user)(?:\/|$)/.test(pathname)) {
    await handleAuthRequest(req, res);
    return;
  }

  if (pathname === SCANNER_PATH) {
    await handleAdvanceScannerRequest(req, res, () => {
      app(req as Request, res as Response);
    });
    return;
  }

  app(req as Request, res as Response);
}
