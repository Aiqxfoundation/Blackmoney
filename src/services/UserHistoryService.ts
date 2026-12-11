import type { TrackedAnalysisRecord, TrackedAnalysisStatus } from '../types/market';

async function requestJson<T>(url: string, token: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `History request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body?.error === 'string' && body.error.trim().length > 0) {
        message = body.error;
      }
    } catch {
      // Ignore invalid error JSON
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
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
