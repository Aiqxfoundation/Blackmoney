import { useMemo, useState } from 'react';
import { ArrowUpRight, History, Search, Trash2 } from 'lucide-react';
import type { AnalysisMode, Timeframe, TrackedAnalysisRecord, TrackedAnalysisStatus } from '../types/market';
import { formatPrice } from '../utils/formatters';

interface UserHistoryPanelProps {
  records: TrackedAnalysisRecord[];
  effectiveAdvanceMode: boolean;
  loading: boolean;
  utcResetLabel?: string;
  onOpenRecord: (symbol: string, timeframe: Timeframe) => void;
  onDeleteRecord: (recordId: string) => void;
}

type StatusFilter = 'ALL' | 'ACTIVE' | 'TARGET_REACHED' | 'ARCHIVE';
type ModeFilter = 'ALL' | AnalysisMode;

function formatRecordStatus(status: TrackedAnalysisStatus): { label: string; tone: string } {
  switch (status) {
    case 'TARGET_REACHED':
      return { label: 'Target Hit', tone: 'text-[#0ECB81] font-semibold' };
    case 'TRACKING':
      return { label: 'Tracking', tone: 'text-[#F0B90B] font-semibold' };
    case 'WAITING_REVERSAL':
      return { label: 'Waiting', tone: 'text-[#F7931A] font-semibold' };
    default:
      return { label: 'Archived', tone: 'text-[#848E9C]' };
  }
}

export function UserHistoryPanel({
  records,
  effectiveAdvanceMode,
  loading,
  utcResetLabel,
  onOpenRecord,
  onDeleteRecord,
}: UserHistoryPanelProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter === 'ACTIVE' && r.status !== 'TRACKING' && r.status !== 'WAITING_REVERSAL') {
        return false;
      }
      if (statusFilter === 'TARGET_REACHED' && r.status !== 'TARGET_REACHED') return false;
      if (statusFilter === 'ARCHIVE' && r.status !== 'ARCHIVED' && r.status !== 'TARGET_REACHED') {
        return false;
      }
      if (modeFilter !== 'ALL' && r.mode !== modeFilter) return false;
      if (!q) return true;
      return r.symbol.toLowerCase().includes(q) || r.timeframe.toLowerCase().includes(q);
    });
  }, [records, statusFilter, modeFilter, search]);

  return (
    <section
      aria-label="Saved Analysis History"
      className="w-full min-w-0 slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139]"
    >
      {/* Row 1: Fixed Title + Search */}
      <div className="px-4 h-12 bg-[#181D25] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <h2 className="text-sm font-display font-semibold text-[#EAECEF] whitespace-nowrap">
            Saved History
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap">
            · {records.length} saved
          </span>
        </div>

        <div className="relative shrink-0">
          <Search className="w-3.5 h-3.5 text-[#848E9C] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter coin or timeframe..."
            className="desk-input h-8 w-48 pl-8 pr-2.5 text-xs rounded-lg placeholder-[#5E6673]"
          />
        </div>
      </div>

      {/* Row 2: Hardcoded Non-Wrapping Filter Bar */}
      <div className="px-4 h-11 bg-[#14181F] flex items-center justify-between gap-2">
        <div className="flex items-center recessed-well p-0.5 rounded-lg gap-0.5 shrink-0">
          {(
            [
              ['ALL', 'All'],
              ['ACTIVE', 'Active'],
              ['TARGET_REACHED', 'Target Hit'],
              ['ARCHIVE', 'Archive'],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`h-7 px-2 text-[11px] font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap inline-flex items-center ${
                statusFilter === key
                  ? 'tactile-key text-[#F0B90B] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {effectiveAdvanceMode && (
          <div className="flex items-center recessed-well p-0.5 rounded-lg gap-0.5 shrink-0">
            {(
              [
                ['ALL', 'All'],
                ['LONG_TERM', 'Long'],
                ['SHORT_TERM', 'Short'],
              ] as Array<[ModeFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModeFilter(key)}
                className={`h-7 px-2 text-[11px] font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap inline-flex items-center ${
                  modeFilter === key
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Compact History List */}
      <div className="divide-y divide-[#2B3139]">
        {loading && records.length === 0 ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 bg-[#181D25] rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1">
            <div className="text-xs font-semibold text-[#EAECEF]">
              {records.length > 0 ? 'No Matching Saved Setups' : 'No Saved Analyses Yet'}
            </div>
            <p className="text-xs text-[#848E9C]">
              {records.length > 0
                ? 'Clear the search box or adjust the status filter above.'
                : 'Open any pair on Chart and click Analyze to track setups here.'}
            </p>
          </div>
        ) : (
          filtered.map((rec) => {
            const st = formatRecordStatus(rec.status);
            const baseAsset = rec.symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || rec.symbol;
            return (
              <div
                key={rec.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#181D25] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                    <span className="font-semibold text-[#EAECEF]">{baseAsset}/USDT</span>
                    <span className="font-mono text-[#F0B90B] font-semibold">
                      {rec.timeframe.toUpperCase()}
                    </span>
                    <span className={st.tone}>{st.label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] truncate">
                    <span
                      className={`font-semibold ${
                        rec.setupDirection === 'LONG'
                          ? 'text-[#0ECB81]'
                          : rec.setupDirection === 'SHORT'
                          ? 'text-[#F6465D]'
                          : 'text-[#848E9C]'
                      }`}
                    >
                      {rec.setupDirection === 'NONE' ? 'WAIT' : rec.setupDirection}
                    </span>
                    {effectiveAdvanceMode && (
                      <>
                        <span className="text-[#363D47]">·</span>
                        <span className="font-mono tabular-nums text-[#B7BDC6]">
                          Pool {rec.poolHealthPct.toFixed(1)}%
                        </span>
                      </>
                    )}
                    {rec.lockedGainPct !== null && (
                      <>
                        <span className="text-[#363D47]">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            rec.status === 'TARGET_REACHED'
                              ? 'font-bold text-[#0ECB81]'
                              : 'text-[#B7BDC6]'
                          }`}
                        >
                          {rec.lockedGainPct >= 0 ? '+' : ''}
                          {rec.lockedGainPct.toFixed(2)}%
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenRecord(rec.symbol, rec.timeframe)}
                    className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-[#F0B90B] hover:text-[#FCD535] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label={`Delete ${rec.symbol} ${rec.timeframe} record`}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#848E9C] hover:text-[#F6465D] hover:bg-[#F6465D]/10 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {records.length > 0 && (
        <div className="px-4 py-2.5 bg-[#10141B] text-[11px] font-mono tabular-nums text-[#848E9C] flex items-center justify-between gap-2">
          <span>
            Showing {filtered.length} of {records.length} saved setups
          </span>
          <span className="text-[#B7BDC6] whitespace-nowrap">
            Resets 00:00 UTC{utcResetLabel ? ` · ${utcResetLabel}` : ''}
          </span>
        </div>
      )}
    </section>
  );
}
