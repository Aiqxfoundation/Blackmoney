import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAuthRequest } from '../../serverless/auth-handler.ts';

export const config = { api: { bodyParser: false } };

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const originalUrl = req.url || '/';
  if (originalUrl !== '/api/admin' && !originalUrl.startsWith('/api/admin/')) {
    req.url = `/api/admin${originalUrl.startsWith('/') ? originalUrl : `/${originalUrl}`}`;
  }
  await handleAuthRequest(req, res);
}
