import type { PoolScannerResponse } from '../types/market';
import { AuthRequestError } from './AuthService';

export const PoolScannerService = {
  async fetch15mPoolTop20(token: string, fresh = false): Promise<PoolScannerResponse> {
    const query = fresh ? '?fresh=1' : '';
    const res = await fetch(`/api/market/scanner/15m-pool${query}`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        Authorization: `Bearer ${token}`,
      },
    });

    const text = await res.text();
    const trimmed = text.trim();
    let parsed: unknown = null;
    if (trimmed && !trimmed.startsWith('<')) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const errObj = parsed as { error?: unknown } | null;
      const message =
        typeof errObj?.error === 'string' && errObj.error.trim().length > 0
          ? errObj.error
          : `Unable to run 15M Pool scanner (${res.status})`;
      throw new AuthRequestError(message, res.status);
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new AuthRequestError('Scanner endpoint returned an unexpected response.', 502);
    }
    return parsed as PoolScannerResponse;
  },
};
