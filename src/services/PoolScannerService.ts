import type { PoolScannerResponse } from '../types/market';

export const PoolScannerService = {
  async fetch15mPoolTop20(token: string, fresh = false): Promise<PoolScannerResponse> {
    const query = fresh ? '?fresh=1' : '';
    const res = await fetch(`/api/market/scanner/15m-pool${query}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      let message = `Unable to run 15M Pool scanner (${res.status})`;
      try {
        const body = (await res.json()) as { error?: unknown };
        if (typeof body?.error === 'string' && body.error.trim().length > 0) {
          message = body.error;
        }
      } catch {
        // Ignore parse failures
      }
      throw new Error(message);
    }

    return (await res.json()) as PoolScannerResponse;
  },
};
