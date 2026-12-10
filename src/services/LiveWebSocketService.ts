import type { Candle, ConnectionStatus, MarketProvider, Timeframe } from '../types/market';
import { HistoricalCandleService } from './HistoricalCandleService';

export interface LiveUpdateCallbacks {
  onCandleUpdate: (candle: Candle, provider: MarketProvider) => void;
  onStatusChange: (status: ConnectionStatus, detail: string) => void;
}

export class LiveWebSocketService {
  private ws: WebSocket | null = null;
  private pollTimer: number | null = null;
  private staleTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private destroyed = false;
  private hasOpenedOnce = false;
  private reconnectAttempt = 0;
  private lastMessageAt = 0;
  private activeSymbol = '';
  private activeInterval: Timeframe = '1h';
  private callbacks: LiveUpdateCallbacks | null = null;

  connect(symbol: string, interval: Timeframe, callbacks: LiveUpdateCallbacks): void {
    this.disconnect();
    this.destroyed = false;
    this.hasOpenedOnce = false;
    this.activeSymbol = symbol.toUpperCase();
    this.activeInterval = interval;
    this.callbacks = callbacks;
    this.reconnectAttempt = 0;
    this.lastMessageAt = Date.now();

    this.openWebSocket();
    this.startStaleMonitor();
  }

  private openWebSocket(): void {
    if (this.destroyed || !this.callbacks) return;

    const streamSymbol = this.activeSymbol.toLowerCase();
    const wsUrl = `wss://data-stream.binance.vision/ws/${streamSymbol}@kline_${this.activeInterval}`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        if (this.destroyed) return;
        this.hasOpenedOnce = true;
        this.reconnectAttempt = 0;
        this.lastMessageAt = Date.now();
        this.stopPollingFallback();
        this.callbacks?.onStatusChange('LIVE_WS', 'Binance WebSocket connected');
      };

      this.ws.onmessage = (event) => {
        if (this.destroyed) return;
        this.lastMessageAt = Date.now();
        try {
          const msg = JSON.parse(event.data as string) as {
            e?: string;
            k?: {
              t: number;
              T: number;
              o: string;
              h: string;
              l: string;
              c: string;
              v: string;
              q: string;
              V: string;
              x: boolean;
            };
          };
          if (msg.e === 'kline' && msg.k) {
            const k = msg.k;
            const candle: Candle = {
              time: Math.floor(k.t / 1000),
              open: Number(k.o),
              high: Number(k.h),
              low: Number(k.l),
              close: Number(k.c),
              volume: Number(k.v),
              closeTime: k.T,
              isClosed: Boolean(k.x),
              quoteVolume: Number(k.q),
              takerBuyBaseVolume: Number.isFinite(Number(k.V)) ? Number(k.V) : null,
            };
            this.callbacks?.onCandleUpdate(candle, 'Binance');
          }
        } catch {
          // Ignore malformed frame
        }
      };

      this.ws.onerror = () => {
        // Handled cleanly in onclose
      };

      this.ws.onclose = () => {
        if (this.destroyed) return;
        this.scheduleReconnectAndPoll();
      };
    } catch {
      this.scheduleReconnectAndPoll();
    }
  }

  private scheduleReconnectAndPoll(): void {
    if (this.destroyed) return;
    this.reconnectAttempt += 1;

    // Immediately activate REST polling so live updates stay active even if WS is blocked
    this.startPollingFallback();

    if (this.hasOpenedOnce) {
      this.callbacks?.onStatusChange(
        'RECONNECTING',
        `WebSocket reconnecting (attempt ${this.reconnectAttempt}); REST sync active`
      );
    }

    // Stop retrying WS after 3 failed attempts if never opened (e.g. sandbox firewall) and rely on REST live sync
    if (!this.hasOpenedOnce && this.reconnectAttempt >= 3) {
      return;
    }

    const backoffMs = Math.min(30_000, 2000 * Math.pow(1.6, Math.min(this.reconnectAttempt, 5)));
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.destroyed) {
        this.openWebSocket();
      }
    }, backoffMs);
  }

  private startPollingFallback(): void {
    if (this.pollTimer !== null || this.destroyed) return;
    const pollMs = this.activeInterval === '1m' ? 4000 : this.activeInterval === '5m' ? 7000 : 12000;

    const runPoll = async () => {
      if (this.destroyed) return;
      try {
        const res = await HistoricalCandleService.fetchKlines(
          this.activeSymbol,
          this.activeInterval,
          50,
          undefined,
          true
        );
        const recent = res.candles.slice(-5);
        if (recent.length > 0 && !this.destroyed) {
          this.lastMessageAt = Date.now();
          for (const bar of recent) {
            this.callbacks?.onCandleUpdate(bar, res.provider);
          }
          this.callbacks?.onStatusChange('LIVE_POLL', `${res.provider} REST live sync`);
        }
      } catch (err) {
        if (!this.destroyed) {
          this.callbacks?.onStatusChange(
            'ERROR',
            err instanceof Error ? err.message : 'Live market feed interrupted'
          );
        }
      }
    };

    void runPoll();
    this.pollTimer = window.setInterval(runPoll, pollMs);
  }

  private stopPollingFallback(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private startStaleMonitor(): void {
    this.staleTimer = window.setInterval(() => {
      if (this.destroyed) return;
      const ageMs = Date.now() - this.lastMessageAt;
      if (ageMs > 30_000) {
        this.callbacks?.onStatusChange('STALE', `No market tick received in ${Math.floor(ageMs / 1000)}s`);
      }
    }, 6000);
  }

  disconnect(): void {
    this.destroyed = true;
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.stopPollingFallback();
    if (this.staleTimer !== null) {
      clearInterval(this.staleTimer);
      this.staleTimer = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}
