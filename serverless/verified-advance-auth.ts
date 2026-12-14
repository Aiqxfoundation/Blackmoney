import type { IncomingMessage } from 'node:http';

const verifiedRequests = new WeakSet<IncomingMessage>();

export function markAdvanceAuthVerified(req: IncomingMessage): void {
  verifiedRequests.add(req);
}

export function consumeAdvanceAuthVerification(req: IncomingMessage): boolean {
  if (!verifiedRequests.has(req)) return false;
  verifiedRequests.delete(req);
  return true;
}
