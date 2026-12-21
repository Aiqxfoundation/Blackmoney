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
  private connectWatchdogTimer: number | null = null;
  private destroyed = false;
  private hasOpenedOnce = false;
  private reconnectAttempt = 0;
  private consecutivePollErrors = 0;
  private lastMessageAt = 0;
  private isPollingInFlight = false;
  private activeSymbol = '';
  private activeInterval: Timeframe = '1h';
  private activeProvider: MarketProvider = 'Binance';
  private lastStatus: ConnectionStatus = 'RECONNECTING';
  private callbacks: LiveUpdateCallbacks | null = null;
  private visibilityListener: (() => void) | null = null;
  private onlineListener: (() => void) | null = null;

  private emitStatus(status: ConnectionStatus, detail: string): void {
    if (this.destroyed) return;
    if (this.lastStatus === status && (status === 'LIVE_WS' || status === 'LIVE_POLL')) {
      return;
    }
    this.lastStatus = status;
    this.callbacks?.onStatusChange(status, detail);
  }

  private clearConnectWatchdog(): void {
    if (this.connectWatchdogTimer !== null) {
      clearTimeout(this.connectWatchdogTimer);
      this.connectWatchdogTimer = null;
    }
  }

  connect(
    symbol: string,
    interval: Timeframe,
    callbacks: LiveUpdateCallbacks,
    initialProvider: MarketProvider = 'Binance'
  ): void {
    this.disconnect();
    this.destroyed = false;
    this.hasOpenedOnce = false;
    this.activeSymbol = symbol.toUpperCase();
    this.activeInterval = interval;
    this.activeProvider = initialProvider;
    this.lastStatus = 'RECONNECTING';
    this.callbacks = callbacks;
    this.reconnectAttempt = 0;
    this.consecutivePollErrors = 0;
    this.lastMessageAt = Date.now();

    if (initialProvider !== 'Binance') {
      this.startPollingFallback();
    } else {
      this.openWebSocket();
    }
    this.startStaleMonitor();
    this.attachLifecycleListeners();
  }

  private attachLifecycleListeners(): void {
    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (this.destroyed) return;
        if (document.visibilityState === 'visible') {
          const idleMs = Date.now() - this.lastMessageAt;
          this.lastMessageAt = Date.now();
          if (idleMs > 12_000) {
            void this.runImmediateRestSync();
            if (
              this.activeProvider === 'Binance' &&
              (!this.ws || this.ws.readyState !== WebSocket.OPEN)
            ) {
              if (this.reconnectTimer !== null) {
                clearTimeout(this.reconnectTimer);
                this.reconnectTimer = null;
              }
              this.openWebSocket();
            }
          }
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }

    if (typeof window !== 'undefined') {
      this.onlineListener = () => {
        if (this.destroyed) return;
        this.lastMessageAt = Date.now();
        this.consecutivePollErrors = 0;
        void this.runImmediateRestSync();
        if (
          this.activeProvider === 'Binance' &&
          (!this.ws || this.ws.readyState !== WebSocket.OPEN)
        ) {
          if (this.reconnectTimer !== null) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
          }
          this.openWebSocket();
        }
      };
      window.addEventListener('online', this.onlineListener);
    }
  }

  private openWebSocket(): void {
    if (this.destroyed || !this.callbacks) return;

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

    this.clearConnectWatchdog();

    const streamSymbol = this.activeSymbol.toLowerCase();
    const wsUrl = `wss://data-stream.binance.vision/ws/${streamSymbol}@kline_${this.activeInterval}`;

    // If WebSocket handshake stalls > 4.5s (e.g. restricted network/sandbox), start REST live sync immediately
    this.connectWatchdogTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        this.startPollingFallback();
      }
    }, 4500);

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        if (this.destroyed) return;
        this.clearConnectWatchdog();
        this.hasOpenedOnce = true;
        this.reconnectAttempt = 0;
        this.consecutivePollErrors = 0;
        this.lastMessageAt = Date.now();
        this.stopPollingFallback();
        this.emitStatus('LIVE_WS', 'EthicX Analysis live stream connected');
      };

      this.ws.onmessage = (event) => {
        if (this.destroyed) return;
        this.lastMessageAt = Date.now();
        this.consecutivePollErrors = 0;
        if (this.lastStatus !== 'LIVE_WS') {
          this.stopPollingFallback();
          this.emitStatus('LIVE_WS', 'EthicX Analysis live stream connected');
        }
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
            const time = Math.floor(Number(k.t) / 1000);
            const open = Number(k.o);
            const high = Number(k.h);
            const low = Number(k.l);
            const close = Number(k.c);
            const volume = Number(k.v);
            const quoteVolume = Number(k.q);
            const takerBuy = Number(k.V);
            if (
              !Number.isFinite(time) ||
              !Number.isFinite(open) ||
              !Number.isFinite(high) ||
              !Number.isFinite(low) ||
              !Number.isFinite(close) ||
              close <= 0
            ) {
              return;
            }
            const candle: Candle = {
              time,
              open,
              high,
              low,
              close,
              volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
              closeTime: Number.isFinite(k.T) ? k.T : (time + 60) * 1000 - 1,
              isClosed: Boolean(k.x),
              quoteVolume: Number.isFinite(quoteVolume) && quoteVolume >= 0 ? quoteVolume : 0,
              takerBuyBaseVolume: Number.isFinite(takerBuy) && takerBuy >= 0 ? takerBuy : null,
            };
            this.callbacks?.onCandleUpdate(candle, 'Binance');
          }
        } catch {
          // Ignore malformed frame
        }
      };

      this.ws.onerror = () => {
        // Handled cleanly in onclose / watchdog
      };

      this.ws.onclose = () => {
        if (this.destroyed) return;
        this.clearConnectWatchdog();
        this.scheduleReconnectAndPoll();
      };
    } catch {
      this.clearConnectWatchdog();
      this.scheduleReconnectAndPoll();
    }
  }

  private scheduleReconnectAndPoll(): void {
    if (this.destroyed) return;
    this.reconnectAttempt += 1;

    // Immediately activate REST polling so live updates stay active even if WS is blocked
    this.startPollingFallback();

    if (this.hasOpenedOnce && this.pollTimer === null) {
      this.emitStatus(
        'RECONNECTING',
        `Reconnecting live feed (attempt ${this.reconnectAttempt})`
      );
    }

    // Stop retrying WS after 3 failed attempts if never opened (e.g. sandbox firewall) and rely on REST live sync
    if (!this.hasOpenedOnce && this.reconnectAttempt >= 3) {
      return;
    }

    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
    }
    const backoffMs = Math.min(30_000, 2000 * Math.pow(1.6, Math.min(this.reconnectAttempt, 5)));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.destroyed) {
        this.openWebSocket();
      }
    }, backoffMs);
  }

  private async runImmediateRestSync(): Promise<void> {
    if (this.destroyed || this.isPollingInFlight) return;
    this.isPollingInFlight = true;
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
        this.consecutivePollErrors = 0;
        for (const bar of recent) {
          this.callbacks?.onCandleUpdate(bar, res.provider);
        }
        if (this.ws?.readyState !== WebSocket.OPEN) {
          const providerLabel = res.provider === 'Binance' ? 'EthicX Analysis' : res.provider;
          this.emitStatus('LIVE_POLL', `${providerLabel} live sync active`);
        } else if (this.lastStatus !== 'LIVE_WS') {
          this.emitStatus('LIVE_WS', 'EthicX Analysis live stream connected');
        }
      }
    } catch (err) {
      if (!this.destroyed) {
        this.consecutivePollErrors += 1;
        if (this.consecutivePollErrors >= 2 && this.ws?.readyState !== WebSocket.OPEN) {
          this.emitStatus(
            'ERROR',
            err instanceof Error ? err.message : 'Live market feed interrupted'
          );
        }
      }
    } finally {
      this.isPollingInFlight = false;
    }
  }

  private startPollingFallback(): void {
    if (this.pollTimer !== null || this.destroyed) return;
    const pollMs = this.activeInterval === '1m' ? 4000 : this.activeInterval === '5m' ? 7000 : 12000;

    void this.runImmediateRestSync();
    this.pollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void this.runImmediateRestSync();
    }, pollMs);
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
      if (typeof document !== 'undefined' && document.hidden) {
        this.lastMessageAt = Date.now();
        return;
      }

      const ageMs = Date.now() - this.lastMessageAt;
      // If quiet for 18s while visible, proactively sync via REST so candles stay live
      if (ageMs > 18_000) {
        this.startPollingFallback();
        if (!this.isPollingInFlight) {
          void this.runImmediateRestSync();
        }
      }

      // If Binance WS has been completely silent > 28s, recycle half-open socket quietly
      if (
        ageMs > 28_000 &&
        this.activeProvider === 'Binance' &&
        this.ws &&
        this.ws.readyState === WebSocket.OPEN
      ) {
        this.openWebSocket();
        return;
      }

      // Only report STALE if both WebSocket and REST polling failed to update for > 60s
      if (ageMs > 60_000 && this.consecutivePollErrors >= 2) {
        this.emitStatus('STALE', `Feed reconnecting (${Math.floor(ageMs / 1000)}s)`);
      }
    }, 6000);
  }

  disconnect(): void {
    this.destroyed = true;
    this.clearConnectWatchdog();
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    if (this.onlineListener && typeof window !== 'undefined') {
      window.removeEventListener('online', this.onlineListener);
      this.onlineListener = null;
    }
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
