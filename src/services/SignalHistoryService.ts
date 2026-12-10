import type { SignalValidationRecord } from '../types/market';

const LIVE_HISTORY_KEY = 'blackmoney_live_signals_v1';
const HISTORICAL_HISTORY_KEY = 'blackmoney_historical_signals_v1';

export class SignalHistoryService {
  static getLiveRecords(): SignalValidationRecord[] {
    return this.readList(LIVE_HISTORY_KEY);
  }

  static getHistoricalRecords(): SignalValidationRecord[] {
    return this.readList(HISTORICAL_HISTORY_KEY);
  }

  // Non-repainting signal recorder: once a CONFIRMED signal is recorded for a candle timestamp,
  // it is locked and never overwritten by subsequent live ticks.
  static recordSignal(record: SignalValidationRecord): {
    live: SignalValidationRecord[];
    historical: SignalValidationRecord[];
  } {
    const key = record.recordKind === 'LIVE' ? LIVE_HISTORY_KEY : HISTORICAL_HISTORY_KEY;
    const list = this.readList(key);

    const existingIdx = list.findIndex(
      (item) =>
        item.coin === record.coin &&
        item.timeframe === record.timeframe &&
        item.mode === record.mode &&
        item.dataTimestamp === record.dataTimestamp
    );

    if (existingIdx >= 0) {
      const existing = list[existingIdx];
      // Prevent repainting of already-confirmed signals
      if (existing.signalStatus === 'CONFIRMED' && existing.candleCloseConfirmation) {
        return {
          live: this.getLiveRecords(),
          historical: this.getHistoricalRecords(),
        };
      }
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }

    const trimmed = list.slice(0, 80);
    localStorage.setItem(key, JSON.stringify(trimmed));

    return {
      live: this.getLiveRecords(),
      historical: this.getHistoricalRecords(),
    };
  }

  static clearRecords(kind: 'LIVE' | 'HISTORICAL'): void {
    localStorage.setItem(kind === 'LIVE' ? LIVE_HISTORY_KEY : HISTORICAL_HISTORY_KEY, JSON.stringify([]));
  }

  private static readList(key: string): SignalValidationRecord[] {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}
