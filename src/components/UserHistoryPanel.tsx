import { useMemo, useState } from 'react';
import { ArrowUpRight, History, Search, Trash2 } from 'lucide-react';
import type { AnalysisMode, Timeframe, TrackedAnalysisRecord, TrackedAnalysisStatus } from '../types/market';
import { formatPrice } from '../utils/formatters';

interface UserHistoryPanelProps {
  records: TrackedAnalysisRecord[];
  effectiveAdvanceMode: boolean;
  loading: boolean;
  onOpenRecord: (symbol: string, timeframe: Timeframe) => void;
  onDeleteRecord: (recordId: string) => void;
}

type StatusFilter = 'ALL' | 'ACTIVE' | 'TARGET_REACHED' | 'ARCHIVE';
type ModeFilter = 'ALL' | AnalysisMode;

function formatRecordStatus(status: TrackedAnalysisStatus): { label: string; tone: string } {
  switch (status) {
    case 'TARGET_REACHED':
      return { label: 'Target Hit', tone: 'text-emerald-700 font-semibold' };
    case 'TRACKING':
      return { label: 'Tracking', tone: 'text-sky-700 font-semibold' };
    case 'WAITING_REVERSAL':
      return { label: 'Waiting', tone: 'text-amber-700 font-semibold' };
    default:
      return { label: 'Archived', tone: 'text-slate-500' };
  }
}

export function UserHistoryPanel({
  records,
  effectiveAdvanceMode,
  loading,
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
      className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80"
    >
      {/* Compact Header & Inline Filters */}
      <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-sky-600 shrink-0" />
            <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 whitespace-nowrap">
              Saved History ({records.length})
            </h2>
          </div>

          <div className="flex items-center recessed-well p-1 rounded-lg">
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
                className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-all whitespace-nowrap ${
                  statusFilter === key
                    ? 'tactile-key text-slate-900 font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {effectiveAdvanceMode && (
            <div className="hidden sm:flex items-center recessed-well p-1 rounded-lg">
              {(
                [
                  ['ALL', 'All'],
                  ['LONG_TERM', 'Long-Term'],
                  ['SHORT_TERM', 'Short-Term'],
                ] as Array<[ModeFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModeFilter(key)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-all whitespace-nowrap ${
                    modeFilter === key
                      ? 'tactile-key text-slate-900 font-semibold'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter coin..."
            className="w-40 sm:w-48 pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>
      </div>

      {/* Mobile Compact History List */}
      <div className="md:hidden divide-y divide-slate-200/70">
        {loading && records.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 font-mono">Loading history...</div>
        ) : filtered.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-500">
            No saved analyses yet. Open any pair and click Analyze.
          </div>
        ) : (
          filtered.map((rec) => {
            const st = formatRecordStatus(rec.status);
            const baseAsset = rec.symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || rec.symbol;
            return (
              <div
                key={rec.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{baseAsset}/USDT</span>
                    <span className="font-mono text-sky-700 font-semibold">
                      {rec.timeframe.toUpperCase()}
                    </span>
                    <span className={st.tone}>{st.label}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                    <span
                      className={`font-semibold ${
                        rec.setupDirection === 'LONG'
                          ? 'text-emerald-700'
                          : rec.setupDirection === 'SHORT'
                          ? 'text-rose-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {rec.setupDirection === 'NONE' ? 'WAIT' : rec.setupDirection}
                    </span>
                    {effectiveAdvanceMode && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          Pool {rec.poolHealthPct.toFixed(1)}%
                        </span>
                      </>
                    )}
                    {rec.lockedGainPct !== null && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            rec.status === 'TARGET_REACHED'
                              ? 'font-bold text-emerald-700'
                              : 'text-slate-600'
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
                    className="tactile-key px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label={`Delete ${rec.symbol} ${rec.timeframe} record`}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Streamlined Table (5 cols Advance / 4 cols Public) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/40 text-[11px] text-slate-500">
              <th className="py-2.5 px-4 font-medium">Market</th>
              <th className="py-2.5 px-4 font-medium">Setup</th>
              {effectiveAdvanceMode ? (
                <>
                  <th className="py-2.5 px-4 font-medium">Entry → Target</th>
                  <th className="py-2.5 px-4 font-medium">Pool · Gain</th>
                </>
              ) : (
                <th className="py-2.5 px-4 font-medium">Status</th>
              )}
              <th className="py-2.5 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {loading && records.length === 0 ? (
              <tr>
                <td
                  colSpan={effectiveAdvanceMode ? 5 : 4}
                  className="py-5 text-center text-slate-500 font-mono"
                >
                  Loading history...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={effectiveAdvanceMode ? 5 : 4} className="py-8 text-center text-slate-500">
                  No saved analyses yet. Open any pair and click Analyze.
                </td>
              </tr>
            ) : (
              filtered.map((rec) => {
                const st = formatRecordStatus(rec.status);
                const baseAsset = rec.symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || rec.symbol;
                return (
                  <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold text-slate-900">
                      {baseAsset}/USDT
                      <span className="ml-1.5 font-mono text-sky-700">
                        {rec.timeframe.toUpperCase()}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          rec.setupDirection === 'LONG'
                            ? 'text-emerald-700'
                            : rec.setupDirection === 'SHORT'
                            ? 'text-rose-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {rec.setupDirection === 'NONE' ? 'WAIT' : rec.setupDirection}
                      </span>
                      {effectiveAdvanceMode && rec.setupType !== 'NONE' && (
                        <span className="text-slate-500"> · {rec.setupType}</span>
                      )}
                      {effectiveAdvanceMode && (
                        <>
                          <span className="text-slate-300 mx-1.5">·</span>
                          <span className={st.tone}>{st.label}</span>
                        </>
                      )}
                    </td>

                    {effectiveAdvanceMode ? (
                      <>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {rec.entryPrice !== null ? `$${formatPrice(rec.entryPrice)}` : '—'} →{' '}
                          {rec.targetPrice !== null ? `$${formatPrice(rec.targetPrice)}` : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={
                              rec.poolMeets70Pct
                                ? 'font-semibold text-emerald-700'
                                : 'text-slate-600'
                            }
                          >
                            {rec.poolHealthPct.toFixed(1)}%
                          </span>
                          {rec.lockedGainPct !== null && (
                            <span
                              className={`ml-2 ${
                                rec.status === 'TARGET_REACHED'
                                  ? 'font-bold text-emerald-700'
                                  : 'text-slate-600'
                              }`}
                            >
                              {rec.lockedGainPct >= 0 ? '+' : ''}
                              {rec.lockedGainPct.toFixed(2)}%
                            </span>
                          )}
                        </td>
                      </>
                    ) : (
                      <td className={`py-2.5 px-4 whitespace-nowrap ${st.tone}`}>
                        {st.label}
                        {rec.status === 'TARGET_REACHED' && rec.lockedGainPct !== null && (
                          <span className="ml-2 font-mono text-emerald-700">
                            +{rec.lockedGainPct.toFixed(2)}%
                          </span>
                        )}
                      </td>
                    )}

                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenRecord(rec.symbol, rec.timeframe)}
                          className="tactile-key px-2.5 py-1 rounded-md text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Open</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          aria-label={`Delete ${rec.symbol} ${rec.timeframe} record`}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
