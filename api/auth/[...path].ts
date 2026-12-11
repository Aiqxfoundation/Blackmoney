import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAuthRequest } from '../../serverless/auth-handler.ts';

export const config = { api: { bodyParser: false } };

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleAuthRequest(req, res);
}
