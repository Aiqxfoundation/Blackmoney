import type { TrackedAnalysisRecord, TrackedAnalysisStatus } from '../types/market';
import { AuthRequestError } from './AuthService';

async function requestJson<T>(url: string, token: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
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
    const body = parsed as { error?: unknown; code?: unknown } | null;
    const message =
      typeof body?.error === 'string' && body.error.trim().length > 0
        ? body.error
        : `History request failed (${res.status})`;
    const code = typeof body?.code === 'string' ? body.code : undefined;
    throw new AuthRequestError(message, res.status, code);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new AuthRequestError('History endpoint returned an unexpected response.', 502);
  }

  return parsed as T;
}

export const UserHistoryService = {
  fetchHistory(token: string): Promise<{ records: TrackedAnalysisRecord[] }> {
    return requestJson<{ records: TrackedAnalysisRecord[] }>('/api/user/history', token, {
      method: 'GET',
    });
  },

  upsertRecord(
    token: string,
    record: TrackedAnalysisRecord,
    archivePreviousForPair = true
  ): Promise<{ record: TrackedAnalysisRecord; records: TrackedAnalysisRecord[] }> {
    return requestJson<{ record: TrackedAnalysisRecord; records: TrackedAnalysisRecord[] }>(
      '/api/user/history/upsert',
      token,
      {
        method: 'POST',
        body: JSON.stringify({ record, archivePreviousForPair }),
      }
    );
  },

  updateStatus(
    token: string,
    recordId: string,
    payload: {
      status: TrackedAnalysisStatus;
      hitPrice?: number | null;
      targetHitAt?: number | null;
      peakPriceReached?: number | null;
      peakGainPct?: number | null;
      lockedGainPct?: number | null;
      note?: string;
    }
  ): Promise<{ record: TrackedAnalysisRecord; records: TrackedAnalysisRecord[] }> {
    return requestJson<{ record: TrackedAnalysisRecord; records: TrackedAnalysisRecord[] }>(
      `/api/user/history/${encodeURIComponent(recordId)}/status`,
      token,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  deleteRecord(
    token: string,
    recordId: string
  ): Promise<{ deletedId: string; records: TrackedAnalysisRecord[] }> {
    return requestJson<{ deletedId: string; records: TrackedAnalysisRecord[] }>(
      `/api/user/history/${encodeURIComponent(recordId)}`,
      token,
      {
        method: 'DELETE',
      }
    );
  },
};
