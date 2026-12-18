import { useMemo, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, Search, Star, X } from 'lucide-react';
import type { MarketSymbol, SignalStatus, ChannelDirection } from '../types/market';
import { CORE_DEFAULT_SYMBOLS } from '../services/MarketDataService';
import { formatPrice } from '../utils/formatters';
import { isStablecoinAsset } from '../utils/stablecoins';
import { NoticeBanner } from './NoticeBanner';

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

  const nonStableSymbols = useMemo(
    () => symbols.filter((s) => !isStablecoinAsset(s.baseAsset || s.symbol, s.name)),
    [symbols]
  );

  const filtered = useMemo(() => {
    const q = normalizedQuery;
    const rawQ = query.trim().toLowerCase();

    // When searching, search across ALL markets regardless of active tab so any asset appears
    if (q) {
      const scored = nonStableSymbols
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
      return nonStableSymbols.filter((s) => favorites.includes(s.symbol));
    }
    if (activeTab === 'RECENT') {
      const orderMap = new Map(recentSymbols.map((sym, idx) => [sym, idx]));
      return nonStableSymbols
        .filter((s) => orderMap.has(s.symbol))
        .sort((a, b) => (orderMap.get(a.symbol) ?? 999) - (orderMap.get(b.symbol) ?? 999));
    }
    if (activeTab === 'TOP_CAP') {
      return [...nonStableSymbols].sort((a, b) => {
        const rA = a.marketCapRank ?? 9999;
        const rB = b.marketCapRank ?? 9999;
        if (rA !== rB) return rA - rB;
        return b.volume24hQuote - a.volume24hQuote;
      });
    }

    const coreRank = new Map(CORE_DEFAULT_SYMBOLS.map((sym, idx) => [sym, idx]));
    return [...nonStableSymbols].sort((a, b) => {
      const cA = coreRank.get(a.symbol) ?? 999;
      const cB = coreRank.get(b.symbol) ?? 999;
      if (cA !== cB) return cA - cB;
      return (a.marketCapRank ?? 9999) - (b.marketCapRank ?? 9999);
    });
  }, [nonStableSymbols, query, normalizedQuery, activeTab, favorites, recentSymbols]);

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
        setResolveError(`"${searchText.trim().toUpperCase()}" not found.`);
      }
    } finally {
      setIsResolvingQuery(false);
    }
  };

  const content = (
    <div className="flex flex-col h-full slab-surface rounded-xl overflow-hidden">
      <div className="p-3 border-b border-[#2B3139] bg-[#181D25]">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-display font-semibold text-[#EAECEF]">Markets</span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 text-[#848E9C] hover:text-[#EAECEF] rounded-md cursor-pointer"
            aria-label="Close markets"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
            placeholder="Search ticker or coin..."
            aria-label="Search cryptocurrency"
            className="w-full desk-input text-xs pl-8 pr-7 py-2 rounded-lg placeholder-[#5E6673]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResolveError(null);
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#848E9C] hover:text-[#EAECEF] cursor-pointer"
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
              className={`h-7 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === tab
                  ? 'tactile-key text-[#F0B90B] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {candidateLookupTicker && !hasExactMatchInList && !isStablecoinAsset(candidateLookupTicker.base) && (
          <div className="p-1.5 mb-1">
            <button
              type="button"
              onClick={() => void handleTriggerLookup(query)}
              disabled={isResolvingQuery}
              className="w-full px-2.5 py-2 rounded-lg bg-[#F0B90B]/10 hover:bg-[#F0B90B]/15 border border-[#F0B90B]/30 text-left transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#FCD535] truncate">
                  Load {candidateLookupTicker.base}/USDT
                </div>
                <div className="text-[10px] text-[#F0B90B]">
                  Fetch live exchange market feed
                </div>
              </div>
              {isResolvingQuery && <Loader2 className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />}
            </button>
            {resolveError && (
              <NoticeBanner tone="error" message={resolveError} className="mt-1.5" />
            )}
          </div>
        )}

        {isLoadingSymbols && symbols.length === 0 ? (
          <div className="p-2.5 space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-11 bg-[#181D25] rounded-lg" />
            ))}
          </div>
        ) : symbolError && symbols.length === 0 ? (
          <div className="p-4 text-center space-y-3">
            <div className="w-8 h-8 rounded-lg bg-[#F6465D]/12 border border-[#F6465D]/30 flex items-center justify-center mx-auto">
              <AlertCircle className="w-4 h-4 text-[#F6465D]" />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-display font-bold text-[#EAECEF]">
                Markets Unavailable
              </div>
              <p className="text-[11px] text-[#848E9C]">{symbolError}</p>
            </div>
            <button
              type="button"
              onClick={onRetrySymbols}
              className="tactile-key h-8 px-3.5 text-xs font-semibold text-[#EAECEF] hover:text-[#FCD535] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-[#F0B90B]" />
              <span>Retry</span>
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#848E9C]">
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
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#F0B90B]/10 border border-[#F0B90B]/40'
                    : 'hover:bg-[#1E2329] border border-transparent'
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
                    className="p-1 text-[#5E6673] hover:text-[#F0B90B] cursor-pointer shrink-0"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${
                        isFav ? 'fill-[#F0B90B] text-[#F0B90B]' : 'text-[#474D57]'
                      }`}
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1">
                      <span className="text-xs font-semibold text-[#EAECEF] truncate">
                        {coin.baseAsset}
                      </span>
                      <span className="text-[10px] text-[#848E9C] font-mono">/{coin.quoteAsset}</span>
                    </div>
                    <div className="text-[11px] text-[#848E9C] truncate max-w-[112px]">
                      {coin.name}
                    </div>
                    {isFav && bgSummary && (
                      <div className="text-[10px] font-mono text-[#848E9C] mt-0.5 truncate">
                        {bgSummary.trend} · {bgSummary.status}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums shrink-0 ml-2">
                  <div className="text-xs font-medium text-[#EAECEF]">
                    ${formatPrice(coin.price)}
                  </div>
                  <div
                    className={`text-[11px] ${
                      isPositive ? 'text-[#0ECB81]' : 'text-[#F6465D]'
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
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex p-2">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[320px] max-w-[85vw] h-full z-10">{content}</div>
        </div>
      )}
    </>
  );
}
