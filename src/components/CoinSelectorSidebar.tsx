import { useMemo, useState } from 'react';
import { Loader2, Search, Star, X } from 'lucide-react';
import type { MarketSymbol, SignalStatus, ChannelDirection } from '../types/market';
import { CORE_DEFAULT_SYMBOLS } from '../services/MarketDataService';
import { formatPrice } from '../utils/formatters';

export interface BackgroundFavSummary {
  trend: ChannelDirection;
  status: SignalStatus;
  updatedAt: number;
}

interface CoinSelectorSidebarProps {
  symbols: MarketSymbol[];
  selectedSymbol: string;
  favorites: string[];
  recentSymbols: string[];
  backgroundSummaries: Record<string, BackgroundFavSummary>;
  onSelectSymbol: (symbol: string) => void;
  onResolveAndSelectSymbol: (query: string) => Promise<boolean>;
  onToggleFavorite: (symbol: string) => void;
  isLoadingSymbols: boolean;
  symbolError: string | null;
  onRetrySymbols: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

type FilterTab = 'ALL' | 'FAVORITES' | 'RECENT' | 'TOP_CAP';

export function CoinSelectorSidebar({
  symbols,
  selectedSymbol,
  favorites,
  recentSymbols,
  backgroundSummaries,
  onSelectSymbol,
  onResolveAndSelectSymbol,
  onToggleFavorite,
  isLoadingSymbols,
  symbolError,
  onRetrySymbols,
  mobileOpen,
  onCloseMobile,
}: CoinSelectorSidebarProps) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [isResolvingQuery, setIsResolvingQuery] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const normalizedQuery = useMemo(
    () => query.trim().toLowerCase().replace(/[/\-\s]+/g, ''),
    [query]
  );

  const candidateLookupTicker = useMemo(() => {
    const raw = query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length < 2 || raw.length > 20) return null;
    const sym = raw.endsWith('USDT') || raw.endsWith('USD') ? raw : `${raw}USDT`;
    const base = sym.replace(/USDT$|USD$/, '');
    return base.length >= 2 ? { symbol: sym, base } : null;
  }, [query]);

  const filtered = useMemo(() => {
    const q = normalizedQuery;
    const rawQ = query.trim().toLowerCase();

    // When searching, search across ALL markets regardless of active tab so any asset appears
    if (q) {
      const scored = symbols
        .map((s) => {
          const base = s.baseAsset.toLowerCase();
          const sym = s.symbol.toLowerCase();
          const name = s.name.toLowerCase();
          let rankScore = 0;
          if (base === q || sym === q || sym === `${q}usdt`) rankScore = 100;
          else if (base.startsWith(q) || sym.startsWith(q)) rankScore = 70;
          else if (name.startsWith(rawQ)) rankScore = 50;
          else if (base.includes(q) || sym.includes(q) || name.includes(rawQ)) rankScore = 25;
          return { s, rankScore };
        })
        .filter((x) => x.rankScore > 0);

      scored.sort((a, b) => {
        if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
        const rA = a.s.marketCapRank ?? 9999;
        const rB = b.s.marketCapRank ?? 9999;
        if (rA !== rB) return rA - rB;
        return b.s.volume24hQuote - a.s.volume24hQuote;
      });
      return scored.map((x) => x.s);
    }

    if (activeTab === 'FAVORITES') {
      return symbols.filter((s) => favorites.includes(s.symbol));
    }
    if (activeTab === 'RECENT') {
      const orderMap = new Map(recentSymbols.map((sym, idx) => [sym, idx]));
      return symbols
        .filter((s) => orderMap.has(s.symbol))
        .sort((a, b) => (orderMap.get(a.symbol) ?? 999) - (orderMap.get(b.symbol) ?? 999));
    }
    if (activeTab === 'TOP_CAP') {
      return [...symbols].sort((a, b) => {
        const rA = a.marketCapRank ?? 9999;
        const rB = b.marketCapRank ?? 9999;
        if (rA !== rB) return rA - rB;
        return b.volume24hQuote - a.volume24hQuote;
      });
    }

    const coreRank = new Map(CORE_DEFAULT_SYMBOLS.map((sym, idx) => [sym, idx]));
    return [...symbols].sort((a, b) => {
      const cA = coreRank.get(a.symbol) ?? 999;
      const cB = coreRank.get(b.symbol) ?? 999;
      if (cA !== cB) return cA - cB;
      return (a.marketCapRank ?? 9999) - (b.marketCapRank ?? 9999);
    });
  }, [symbols, query, normalizedQuery, activeTab, favorites, recentSymbols]);

  const hasExactMatchInList = useMemo(() => {
    if (!candidateLookupTicker) return true;
    return filtered.some(
      (s) =>
        s.symbol === candidateLookupTicker.symbol ||
        s.baseAsset === candidateLookupTicker.base
    );
  }, [filtered, candidateLookupTicker]);

  const handleTriggerLookup = async (searchText: string) => {
    if (isResolvingQuery) return;
    setIsResolvingQuery(true);
    setResolveError(null);
    try {
      const ok = await onResolveAndSelectSymbol(searchText);
      if (ok) {
        onCloseMobile();
      } else {
        setResolveError(`No live market found for "${searchText.trim().toUpperCase()}".`);
      }
    } finally {
      setIsResolvingQuery(false);
    }
  };

  const content = (
    <div className="flex flex-col h-full slab-surface rounded-xl overflow-hidden">
      <div className="p-3.5 border-b border-slate-200/80">
        <div className="flex items-center justify-between mb-3 lg:hidden">
          <span className="text-xs font-semibold text-slate-800">Markets</span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
            aria-label="Close markets"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (resolveError) setResolveError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                e.preventDefault();
                if (filtered.length > 0 && hasExactMatchInList) {
                  onSelectSymbol(filtered[0].symbol);
                  onCloseMobile();
                } else if (candidateLookupTicker) {
                  void handleTriggerLookup(query);
                } else if (filtered.length > 0) {
                  onSelectSymbol(filtered[0].symbol);
                  onCloseMobile();
                }
              }
            }}
            placeholder="Search any coin or ticker..."
            aria-label="Search cryptocurrency"
            className="w-full recessed-well text-slate-900 placeholder-slate-400 text-xs pl-8 pr-7 py-2 rounded-lg focus:outline-none focus:border-sky-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResolveError(null);
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 mt-2.5 recessed-well p-1 rounded-lg">
          {(
            [
              ['ALL', 'All'],
              ['FAVORITES', 'Favs'],
              ['RECENT', 'Recent'],
              ['TOP_CAP', 'Top'],
            ] as Array<[FilterTab, string]>
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`py-1.5 text-[11px] font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                activeTab === tab
                  ? 'tactile-key text-slate-900 font-semibold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {candidateLookupTicker && !hasExactMatchInList && (
          <div className="p-1.5 mb-1">
            <button
              type="button"
              onClick={() => void handleTriggerLookup(query)}
              disabled={isResolvingQuery}
              className="w-full px-2.5 py-2 rounded-lg bg-sky-50 hover:bg-sky-100/80 border border-sky-200 text-left transition-all cursor-pointer disabled:opacity-60 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-sky-900 truncate">
                  Load {candidateLookupTicker.base}/USDT
                </div>
                <div className="text-[10px] text-sky-700">
                  Verify on exchange & apply BLACKMONEY strategy
                </div>
              </div>
              {isResolvingQuery && <Loader2 className="w-3.5 h-3.5 text-sky-600 animate-spin shrink-0" />}
            </button>
            {resolveError && (
              <p className="mt-1 px-1 text-[11px] text-rose-600">{resolveError}</p>
            )}
          </div>
        )}

        {isLoadingSymbols && symbols.length === 0 ? (
          <div className="p-2.5 space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-11 bg-slate-200/70 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : symbolError && symbols.length === 0 ? (
          <div className="p-4 text-xs text-rose-600 space-y-2.5">
            <p>{symbolError}</p>
            <button
              type="button"
              onClick={onRetrySymbols}
              className="tactile-key px-3 py-1.5 text-slate-800 rounded-lg cursor-pointer"
            >
              Retry Feed
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            {candidateLookupTicker
              ? `Click "Load ${candidateLookupTicker.base}/USDT" above to fetch live data.`
              : 'No markets found'}
          </div>
        ) : (
          filtered.map((coin) => {
            const isSelected = coin.symbol === selectedSymbol;
            const isFav = favorites.includes(coin.symbol);
            const isPositive = coin.priceChangePercent24h >= 0;
            const bgSummary = backgroundSummaries[coin.symbol];

            return (
              <div
                key={coin.symbol}
                onClick={() => {
                  onSelectSymbol(coin.symbol);
                  onCloseMobile();
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSymbol(coin.symbol);
                    onCloseMobile();
                  }
                }}
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-sky-50/90 border border-sky-200 shadow-2xs'
                    : 'hover:bg-slate-100/75 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(coin.symbol);
                    }}
                    aria-label={isFav ? `Remove ${coin.baseAsset} from favorites` : `Add ${coin.baseAsset} to favorites`}
                    className="p-1 text-slate-400 hover:text-amber-500 cursor-pointer shrink-0"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isFav ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                      }`}
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1">
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {coin.baseAsset}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">/{coin.quoteAsset}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-[112px]">
                      {coin.name}
                    </div>
                    {isFav && bgSummary && (
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                        {bgSummary.trend} · {bgSummary.status}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums shrink-0 ml-2">
                  <div className="text-xs font-medium text-slate-900">
                    ${formatPrice(coin.price)}
                  </div>
                  <div
                    className={`text-[11px] ${
                      isPositive ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {isPositive ? '+' : ''}
                    {coin.priceChangePercent24h.toFixed(2)}%
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[256px] shrink-0 xl:h-[calc(100vh-5.25rem)] sticky top-2.5">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex p-2">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[290px] max-w-[85vw] h-full z-10">{content}</div>
        </div>
      )}
    </>
  );
}
