import type { Request, Response } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from '../../../server.ts';
import { handleAdvanceScannerRequest } from '../../../serverless/auth-handler.ts';

export const config = {
  api: { bodyParser: false },
  maxDuration: 60,
};

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  await handleAdvanceScannerRequest(req, res, () => {
    app(req as Request, res as Response);
  });
}
