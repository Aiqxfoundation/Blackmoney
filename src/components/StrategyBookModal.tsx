import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Share2,
  X,
} from 'lucide-react';

interface StrategyBookModalProps {
  open: boolean;
  onClose: () => void;
}

interface ChapterItem {
  id: string;
  number: string;
  title: string;
  subtitle: string;
}

const CHAPTERS: ChapterItem[] = [
  {
    id: 'ch-1',
    number: '01',
    title: 'Philosophy & Core Edge',
    subtitle: 'Why channels, volume absorption, and the 23.61% zone work together',
  },
  {
    id: 'ch-2',
    number: '02',
    title: 'Main & Forming Channels',
    subtitle: 'Reading structural Peak-to-Bottom boundaries and live counter-trends',
  },
  {
    id: 'ch-3',
    number: '03',
    title: 'Fibonacci & 23.61% Zone',
    subtitle: 'Exact orientation rules, decision triggers, and Double Fib targets',
  },
  {
    id: 'ch-4',
    number: '04',
    title: 'Volume Pools & Golden Bars',
    subtitle: 'The 70% Net Absorption Law and climax footprint reading',
  },
  {
    id: 'ch-5',
    number: '05',
    title: 'XXX Fake Breakouts',
    subtitle: 'Separating liquidity traps from wick sweeps and real breakouts',
  },
  {
    id: 'ch-6',
    number: '06',
    title: 'Multi-Timeframe Alignment',
    subtitle: 'Combining 1D / 4H / 1H swing structure with 15M / 5M / 1M timing',
  },
  {
    id: 'ch-7',
    number: '07',
    title: 'Execution & Risk Playbook',
    subtitle: 'When to enter, where to place stops, targets, and invalidation rules',
  },
];

function DiagramChannelsOverview() {
  return (
    <figure className="my-5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <svg
        viewBox="0 0 760 320"
        className="w-full h-auto"
        role="img"
        aria-label="Main Channel transitioning into a Forming Channel"
      >
        <defs>
          <linearGradient id="mainBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff1f2" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#ffe4e6" stopOpacity="0.35" />
          </linearGradient>
          <linearGradient id="formBg" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#d1fae5" stopOpacity="0.3" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="760" height="320" rx="10" fill="#f8fafc" />
        <line x1="40" y1="70" x2="720" y2="70" stroke="#e2e8f0" strokeDasharray="3 4" />
        <line x1="40" y1="150" x2="720" y2="150" stroke="#e2e8f0" strokeDasharray="3 4" />
        <line x1="40" y1="230" x2="720" y2="230" stroke="#e2e8f0" strokeDasharray="3 4" />

        {/* Main Bearish Channel */}
        <polygon points="65,42 420,178 420,275 65,139" fill="url(#mainBg)" />
        <line x1="65" y1="42" x2="420" y2="178" stroke="#e11d48" strokeWidth="2.5" />
        <line x1="65" y1="139" x2="420" y2="275" stroke="#e11d48" strokeWidth="2.5" />
        <line x1="65" y1="90.5" x2="420" y2="226.5" stroke="#fb7185" strokeWidth="1.2" strokeDasharray="4 4" />

        {/* Forming Bullish Channel */}
        <polygon points="428,268 705,152 705,212 428,298" fill="url(#formBg)" />
        <line x1="428" y1="268" x2="705" y2="152" stroke="#059669" strokeWidth="2" strokeDasharray="6 4" />
        <line x1="428" y1="298" x2="705" y2="212" stroke="#059669" strokeWidth="2" strokeDasharray="6 4" />

        {/* 23.61% Trigger Zone Band */}
        <rect x="40" y="206" width="685" height="18" fill="#f59e0b" fillOpacity="0.16" />
        <line x1="40" y1="215" x2="725" y2="215" stroke="#d97706" strokeWidth="1.8" strokeDasharray="5 3" />
        <text x="590" y="201" fill="#b45309" fontSize="11" fontWeight="700" fontFamily="monospace">
          23.61% ZONE
        </text>

        {/* Price Action Candles inside Main */}
        <polyline
          points="80,62 115,120 155,82 200,165 245,122 295,212 345,168 405,264"
          fill="none"
          stroke="#334155"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Price Action inside Forming */}
        <polyline
          points="405,264 445,286 485,252 528,266 575,218 625,232 678,176"
          fill="none"
          stroke="#0f172a"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Golden Climax Candle Markers */}
        <rect x="88" y="54" width="10" height="28" rx="2" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
        <circle cx="93" cy="44" r="4" fill="#d97706" />
        <text x="106" y="47" fill="#b45309" fontSize="10.5" fontWeight="700">
          Golden Sell (Peak Distribution)
        </text>

        <rect x="400" y="246" width="10" height="28" rx="2" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
        <circle cx="405" cy="285" r="4" fill="#d97706" />
        <text x="305" y="303" fill="#b45309" fontSize="10.5" fontWeight="700">
          Golden Buy (Bottom Absorption)
        </text>

        <rect x="570" y="206" width="10" height="24" rx="2" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" />
        <text x="586" y="242" fill="#047857" fontSize="10.5" fontWeight="700">
          Golden Breakout Push
        </text>

        {/* Labels */}
        <rect x="58" y="14" width="175" height="22" rx="5" fill="#e11d48" />
        <text x="145" y="29" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">
          MAIN CHANNEL (COMPLETED)
        </text>

        <rect x="515" y="122" width="185" height="22" rx="5" fill="#059669" />
        <text x="607" y="137" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="700">
          FORMING CHANNEL (LIVE)
        </text>

        <text x="46" y="42" fill="#e11d48" fontSize="10" fontWeight="700">
          PEAK (100%)
        </text>
        <text x="408" y="298" fill="#0284c7" fontSize="10" fontWeight="700">
          BOTTOM (0%)
        </text>
      </svg>
      <figcaption className="mt-2.5 text-xs text-slate-600 leading-relaxed">
        <strong>Figure 1 — Dual-Channel Architecture:</strong> The completed <strong>Main Channel</strong> anchors your Peak-to-Bottom Fibonacci grid and supply pool. Once price turns off the Bottom with Golden Buy absorption, the live <strong>Forming Channel</strong> guides price into the <strong>23.61% Decision Zone</strong>.
      </figcaption>
    </figure>
  );
}

function DiagramFibonacciOrientation() {
  return (
    <figure className="my-5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <svg
        viewBox="0 0 760 290"
        className="w-full h-auto"
        role="img"
        aria-label="Peak to Bottom Fibonacci Orientation for Bearish and Bullish Main Channels"
      >
        <rect x="0" y="0" width="760" height="290" rx="10" fill="#f8fafc" />

        {/* Left Card: Bearish Main Channel -> Long Reversal */}
        <rect x="18" y="16" width="352" height="258" rx="8" fill="#ffffff" stroke="#e2e8f0" />
        <text x="34" y="38" fill="#0f172a" fontSize="12.5" fontWeight="700">
          A. Bearish Main Channel (Downtrend Anchor)
        </text>
        <text x="34" y="54" fill="#64748b" fontSize="10.5">
          100% at Peak (Top) · 0% at Bottom · 23.61% Triggers Long Reversal
        </text>

        <line x1="40" y1="74" x2="346" y2="74" stroke="#9333ea" strokeWidth="1.6" />
        <text x="42" y="70" fill="#7e22ce" fontSize="10" fontWeight="700" fontFamily="monospace">
          100% PEAK (Full Reversal Target)
        </text>

        <line x1="40" y1="138" x2="346" y2="138" stroke="#94a3b8" strokeDasharray="3 3" />
        <text x="275" y="134" fill="#64748b" fontSize="9.5" fontFamily="monospace">
          61.8% Zone
        </text>

        <line x1="40" y1="158" x2="346" y2="158" stroke="#cbd5e1" strokeDasharray="3 3" />
        <text x="275" y="154" fill="#64748b" fontSize="9.5" fontFamily="monospace">
          50.0% Mid
        </text>

        <line x1="40" y1="178" x2="346" y2="178" stroke="#cbd5e1" strokeDasharray="3 3" />
        <text x="275" y="174" fill="#64748b" fontSize="9.5" fontFamily="monospace">
          38.2% Step
        </text>

        <rect x="40" y="196" width="306" height="16" fill="#f59e0b" fillOpacity="0.18" />
        <line x1="40" y1="204" x2="346" y2="204" stroke="#d97706" strokeWidth="1.8" />
        <text x="42" y="200" fill="#b45309" fontSize="10" fontWeight="700" fontFamily="monospace">
          23.61% DECISION ZONE (LONG ENTRY)
        </text>

        <line x1="40" y1="244" x2="346" y2="244" stroke="#0284c7" strokeWidth="1.6" />
        <text x="42" y="258" fill="#0369a1" fontSize="10" fontWeight="700" fontFamily="monospace">
          0% BOTTOM (Stop-Loss Reference Below)
        </text>

        <polyline
          points="65,78 145,240 190,202 250,154 315,82"
          fill="none"
          stroke="#059669"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="190" cy="202" r="5" fill="#059669" stroke="#ffffff" strokeWidth="1.5" />

        {/* Right Card: Bullish Main Channel -> Short Reversal */}
        <rect x="390" y="16" width="352" height="258" rx="8" fill="#ffffff" stroke="#e2e8f0" />
        <text x="406" y="38" fill="#0f172a" fontSize="12.5" fontWeight="700">
          B. Bullish Main Channel (Uptrend Anchor)
        </text>
        <text x="406" y="54" fill="#64748b" fontSize="10.5">
          0% at Peak (Top) · 100% at Bottom · 23.61% Triggers Short Reversal
        </text>

        <line x1="412" y1="74" x2="718" y2="74" stroke="#0284c7" strokeWidth="1.6" />
        <text x="414" y="70" fill="#0369a1" fontSize="10" fontWeight="700" fontFamily="monospace">
          0% PEAK (Stop-Loss Reference Above)
        </text>

        <rect x="412" y="106" width="306" height="16" fill="#f59e0b" fillOpacity="0.18" />
        <line x1="412" y1="114" x2="718" y2="114" stroke="#d97706" strokeWidth="1.8" />
        <text x="414" y="110" fill="#b45309" fontSize="10" fontWeight="700" fontFamily="monospace">
          23.61% DECISION ZONE (SHORT ENTRY)
        </text>

        <line x1="412" y1="140" x2="718" y2="140" stroke="#cbd5e1" strokeDasharray="3 3" />
        <text x="647" y="136" fill="#64748b" fontSize="9.5" fontFamily="monospace">
          38.2% Step
        </text>

        <line x1="412" y1="160" x2="718" y2="160" stroke="#cbd5e1" strokeDasharray="3 3" />
        <text x="647" y="156" fill="#64748b" fontSize="9.5" fontFamily="monospace">
          50.0% Mid
        </text>

        <line x1="412" y1="180" x2="718" y2="180" stroke="#94a3b8" strokeDasharray="3 3" />
        <text x="647" y="176" fill="#64748b" fontSize="9.5" fontFamily="monospace">
          61.8% Zone
        </text>

        <line x1="412" y1="244" x2="718" y2="244" stroke="#9333ea" strokeWidth="1.6" />
        <text x="414" y="258" fill="#7e22ce" fontSize="10" fontWeight="700" fontFamily="monospace">
          100% BOTTOM (Full Reversal Target)
        </text>

        <polyline
          points="435,238 518,76 566,116 628,164 692,238"
          fill="none"
          stroke="#e11d48"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="566" cy="116" r="5" fill="#e11d48" stroke="#ffffff" strokeWidth="1.5" />
      </svg>
      <figcaption className="mt-2.5 text-xs text-slate-600 leading-relaxed">
        <strong>Figure 2 — Peak-to-Bottom Fibonacci Grid:</strong> Fibonacci is always anchored to the <strong>Main Channel&apos;s true Peak and Bottom</strong>. The <strong>0%</strong> line always marks the extreme edge where reversal begins (and invalidation sits), while <strong>100%</strong> marks the full opposite structural target.
      </figcaption>
    </figure>
  );
}

function DiagramVolumePools() {
  return (
    <figure className="my-5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <svg
        viewBox="0 0 760 230"
        className="w-full h-auto"
        role="img"
        aria-label="Supply Pool versus Liquidity Pool and 70 percent absorption threshold"
      >
        <rect x="0" y="0" width="760" height="230" rx="10" fill="#f8fafc" />

        {/* Box 1: Main Pool */}
        <rect x="20" y="18" width="230" height="194" rx="8" fill="#ffffff" stroke="#fecdd3" strokeWidth="1.5" />
        <text x="36" y="42" fill="#be123c" fontSize="11.5" fontWeight="700">
          1. MAIN POOL (SUPPLY)
        </text>
        <text x="36" y="59" fill="#64748b" fontSize="10">
          Net Sell = Red Sell − Green Buy
        </text>
        <rect x="36" y="76" width="198" height="20" rx="4" fill="#ffe4e6" />
        <rect x="36" y="76" width="166" height="20" rx="4" fill="#e11d48" />
        <text x="36" y="112" fill="#0f172a" fontSize="10.5" fontFamily="monospace" fontWeight="700">
          Red Sell: 100K | Green Buy: 40K
        </text>
        <text x="36" y="130" fill="#be123c" fontSize="11" fontFamily="monospace" fontWeight="700">
          Net Supply Target = 60K
        </text>
        <text x="36" y="156" fill="#475569" fontSize="10">
          • Top 5 highest volume candles marked
        </text>
        <text x="36" y="172" fill="#475569" fontSize="10">
          • Peak &amp; Bottom climax bars highlighted
        </text>
        <text x="36" y="188" fill="#475569" fontSize="10">
          • Establishes supply wall to absorb
        </text>

        {/* Arrow 1 -> 2 */}
        <text x="262" y="115" fill="#64748b" fontSize="18" fontWeight="700">
          →
        </text>

        {/* Box 2: Forming Pool */}
        <rect x="286" y="18" width="230" height="194" rx="8" fill="#ffffff" stroke="#a7f3d0" strokeWidth="1.5" />
        <text x="302" y="42" fill="#047857" fontSize="11.5" fontWeight="700">
          2. FORMING POOL (DEMAND)
        </text>
        <text x="302" y="59" fill="#64748b" fontSize="10">
          Net Buy = Green Buy − Red Sell
        </text>
        <rect x="302" y="76" width="198" height="20" rx="4" fill="#d1fae5" />
        <rect x="302" y="76" width="152" height="20" rx="4" fill="#059669" />
        <text x="302" y="112" fill="#0f172a" fontSize="10.5" fontFamily="monospace" fontWeight="700">
          Green Buy: 75K | Red Sell: 30K
        </text>
        <text x="302" y="130" fill="#047857" fontSize="11" fontFamily="monospace" fontWeight="700">
          Net Demand Built = 45K
        </text>
        <text x="302" y="156" fill="#475569" fontSize="10">
          • Top 3 highest bars marked in Gold
        </text>
        <text x="302" y="172" fill="#475569" fontSize="10">
          • Gold shifts automatically if a new
        </text>
        <text x="302" y="188" fill="#475569" fontSize="10">
          &nbsp;&nbsp;live candle prints higher volume
        </text>

        {/* Arrow 2 -> 3 */}
        <text x="528" y="115" fill="#64748b" fontSize="18" fontWeight="700">
          →
        </text>

        {/* Box 3: 70% Health Check */}
        <rect x="552" y="18" width="188" height="194" rx="8" fill="#ffffff" stroke="#fde68a" strokeWidth="1.5" />
        <text x="568" y="42" fill="#b45309" fontSize="11.5" fontWeight="700">
          3. 70% HEALTH LAW
        </text>
        <text x="568" y="60" fill="#0f172a" fontSize="11" fontFamily="monospace" fontWeight="700">
          45K / 60K = 75.0%
        </text>
        <rect x="568" y="76" width="156" height="16" rx="8" fill="#e2e8f0" />
        <rect x="568" y="76" width="117" height="16" rx="8" fill="#059669" />
        <line x1="677" y1="70" x2="677" y2="98" stroke="#0f172a" strokeWidth="2" />
        <text x="665" y="108" fill="#0f172a" fontSize="9.5" fontWeight="700">
          70%
        </text>
        <rect x="568" y="122" width="156" height="24" rx="5" fill="#ecfdf5" stroke="#a7f3d0" />
        <text x="646" y="138" textAnchor="middle" fill="#047857" fontSize="10.5" fontWeight="700">
          STRONG HEALTH (≥ 70%)
        </text>
        <text x="568" y="166" fill="#475569" fontSize="10">
          &lt; 40%: Early / Unproven
        </text>
        <text x="568" y="182" fill="#475569" fontSize="10">
          40–69%: Building Momentum
        </text>
        <text x="568" y="198" fill="#047857" fontSize="10" fontWeight="700">
          ≥ 70%: High-Probability Fuel
        </text>
      </svg>
      <figcaption className="mt-2.5 text-xs text-slate-600 leading-relaxed">
        <strong>Figure 3 — Net Volume Pool Absorption:</strong> Rather than trusting total volume alone, the strategy subtracts opposing volume inside the Main Channel, then tracks whether live counter-pressure absorbs at least <strong>70%</strong> of that net pool.
      </figcaption>
    </figure>
  );
}

function DiagramXXXPatterns() {
  return (
    <figure className="my-5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <svg
        viewBox="0 0 760 220"
        className="w-full h-auto"
        role="img"
        aria-label="Comparison of Wick-Only sweep, XXX Fake Breakout trap, and Sustained Breakout"
      >
        <rect x="0" y="0" width="760" height="220" rx="10" fill="#f8fafc" />

        {/* Panel 1: Wick Only */}
        <rect x="16" y="16" width="232" height="188" rx="8" fill="#ffffff" stroke="#e2e8f0" />
        <text x="30" y="38" fill="#0f172a" fontSize="11.5" fontWeight="700">
          1. Wick-Only Sweep (NOT XXX)
        </text>
        <line x1="30" y1="86" x2="232" y2="86" stroke="#e11d48" strokeWidth="2" />
        <line x1="30" y1="148" x2="232" y2="148" stroke="#e11d48" strokeWidth="2" />
        <line x1="90" y1="98" x2="90" y2="132" stroke="#059669" strokeWidth="2" />
        <rect x="82" y="104" width="16" height="22" fill="#059669" />
        {/* Wick pierces lower, closes inside */}
        <line x1="132" y1="108" x2="132" y2="176" stroke="#e11d48" strokeWidth="2.2" />
        <rect x="124" y="114" width="16" height="26" fill="#e11d48" />
        <line x1="174" y1="98" x2="174" y2="136" stroke="#059669" strokeWidth="2" />
        <rect x="166" y="106" width="16" height="20" fill="#059669" />
        <text x="30" y="194" fill="#64748b" fontSize="10">
          Shadow pokes out, body closes inside → Wait
        </text>

        {/* Panel 2: XXX Fake Breakout */}
        <rect x="264" y="16" width="232" height="188" rx="8" fill="#ffffff" stroke="#a7f3d0" strokeWidth="1.6" />
        <text x="278" y="38" fill="#047857" fontSize="11.5" fontWeight="700">
          2. True XXX Trap (REVERSAL)
        </text>
        <line x1="278" y1="86" x2="480" y2="86" stroke="#e11d48" strokeWidth="2" />
        <line x1="278" y1="148" x2="480" y2="148" stroke="#e11d48" strokeWidth="2" />
        {/* Candle closes outside */}
        <line x1="334" y1="138" x2="334" y2="180" stroke="#e11d48" strokeWidth="2" />
        <rect x="326" y="146" width="16" height="26" fill="#e11d48" />
        {/* Next candle closes back inside */}
        <line x1="378" y1="110" x2="378" y2="168" stroke="#059669" strokeWidth="2" />
        <rect x="370" y="116" width="16" height="40" fill="#059669" />
        <circle cx="378" cy="182" r="9" fill="#059669" />
        <text x="378" y="185.5" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="700">
          X
        </text>
        <line x1="422" y1="90" x2="422" y2="128" stroke="#059669" strokeWidth="2" />
        <rect x="414" y="96" width="16" height="24" fill="#059669" />
        <text x="278" y="198" fill="#047857" fontSize="10" fontWeight="700">
          Close outside → Reclaim close inside → Trade!
        </text>

        {/* Panel 3: Sustained Breakout */}
        <rect x="512" y="16" width="232" height="188" rx="8" fill="#ffffff" stroke="#fecdd3" strokeWidth="1.6" />
        <text x="526" y="38" fill="#be123c" fontSize="11.5" fontWeight="700">
          3. Sustained Breakout (DO NOT FADE)
        </text>
        <line x1="526" y1="86" x2="728" y2="86" stroke="#059669" strokeWidth="2" />
        <line x1="526" y1="148" x2="728" y2="148" stroke="#059669" strokeWidth="2" />
        <line x1="572" y1="126" x2="572" y2="174" stroke="#e11d48" strokeWidth="2" />
        <rect x="564" y="138" width="16" height="28" fill="#e11d48" />
        <line x1="614" y1="156" x2="614" y2="188" stroke="#e11d48" strokeWidth="2" />
        <rect x="606" y="162" width="16" height="20" fill="#e11d48" />
        <line x1="656" y1="164" x2="656" y2="196" stroke="#e11d48" strokeWidth="2" />
        <rect x="648" y="170" width="16" height="22" fill="#e11d48" />
        <text x="526" y="200" fill="#be123c" fontSize="10" fontWeight="700">
          Multiple closes outside → Genuine trend break
        </text>
      </svg>
      <figcaption className="mt-2.5 text-xs text-slate-600 leading-relaxed">
        <strong>Figure 4 — XXX Fake Breakout Filter:</strong> A true <strong>XXX Trap</strong> requires an actual candle close outside the channel followed within 1–6 candles by a strong candle closing back inside. Wick-only pokes are noise; sustained outside closes mean a real breakout.
      </figcaption>
    </figure>
  );
}

function DiagramTradeBlueprint() {
  return (
    <figure className="my-5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <svg
        viewBox="0 0 760 255"
        className="w-full h-auto"
        role="img"
        aria-label="Trade Blueprint showing Entry at 23.61 percent, Stop Loss beyond 0 percent, and Fibonacci Targets"
      >
        <rect x="0" y="0" width="760" height="255" rx="10" fill="#f8fafc" />

        {/* Fib Price Ladder */}
        <line x1="50" y1="36" x2="710" y2="36" stroke="#9333ea" strokeWidth="2" />
        <text x="54" y="30" fill="#7e22ce" fontSize="10.5" fontWeight="700" fontFamily="monospace">
          TARGET 4 (FULL): 100% PEAK
        </text>

        <line x1="50" y1="78" x2="710" y2="78" stroke="#cbd5e1" strokeDasharray="4 3" />
        <text x="54" y="72" fill="#475569" fontSize="10" fontFamily="monospace">
          TARGET 3: 61.8% GOLDEN ZONE
        </text>

        <line x1="50" y1="106" x2="710" y2="106" stroke="#cbd5e1" strokeDasharray="4 3" />
        <text x="54" y="100" fill="#475569" fontSize="10" fontFamily="monospace">
          TARGET 2: 50.0% EQUILIBRIUM
        </text>

        <line x1="50" y1="134" x2="710" y2="134" stroke="#cbd5e1" strokeDasharray="4 3" />
        <text x="54" y="128" fill="#475569" fontSize="10" fontFamily="monospace">
          TARGET 1 (SCALE / MOVE STOP TO BE): 38.2%
        </text>

        {/* Entry Zone */}
        <rect x="50" y="160" width="660" height="20" fill="#f59e0b" fillOpacity="0.18" />
        <line x1="50" y1="170" x2="710" y2="170" stroke="#d97706" strokeWidth="2.2" />
        <text x="54" y="156" fill="#b45309" fontSize="10.5" fontWeight="700" fontFamily="monospace">
          ENTRY TRIGGER: 23.61% DECISION ZONE (CONFIRMED CLOSE + ≥70% POOL OR XXX)
        </text>

        {/* 0% Bottom & Stop Loss */}
        <line x1="50" y1="212" x2="710" y2="212" stroke="#0284c7" strokeWidth="1.6" />
        <text x="54" y="207" fill="#0369a1" fontSize="10" fontWeight="700" fontFamily="monospace">
          0% EXTREME (MAIN CHANNEL BOTTOM)
        </text>

        <line x1="50" y1="234" x2="710" y2="234" stroke="#e11d48" strokeWidth="1.8" strokeDasharray="5 3" />
        <text x="54" y="247" fill="#be123c" fontSize="10.5" fontWeight="700" fontFamily="monospace">
          INVALIDATION &amp; STOP-LOSS: BELOW 0% + SAFETY BUFFER
        </text>

        {/* Trade Trajectory */}
        <polyline
          points="320,210 385,170 435,182 480,134 540,106 595,78 665,36"
          fill="none"
          stroke="#059669"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="385" cy="170" r="6" fill="#059669" stroke="#ffffff" strokeWidth="2" />
        <circle cx="480" cy="134" r="4.5" fill="#0284c7" />
        <circle cx="595" cy="78" r="4.5" fill="#0284c7" />
        <circle cx="665" cy="36" r="5.5" fill="#9333ea" stroke="#ffffff" strokeWidth="1.5" />
      </svg>
      <figcaption className="mt-2.5 text-xs text-slate-600 leading-relaxed">
        <strong>Figure 5 — Complete Trade Blueprint (Long Reversal Example):</strong> Enter only after a confirmed candle close validates the <strong>23.61% Zone</strong>, anchor protective Stop-Loss outside <strong>0% + buffer</strong>, secure partial profits at <strong>38.2% / 50% / 61.8%</strong>, and trail the remainder toward <strong>100%</strong>. For Short reversals from a Bullish Main Channel, invert this exact blueprint downward.
      </figcaption>
    </figure>
  );
}

function buildDownloadableHtml(articleHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>BLACKMONEY Strategy Playbook — Complete Trading Guide</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #334155; background: #f8fafc; margin: 0; padding: 32px 16px; line-height: 1.65; }
  .book { max-width: 880px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 40px 44px; box-shadow: 0 10px 30px rgba(15,23,42,0.06); }
  .cover { border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 28px; }
  .cover h1 { font-size: 28px; margin: 0 0 6px; color: #0f172a; letter-spacing: -0.02em; }
  .cover p { margin: 0; color: #64748b; font-size: 14px; }
  article > * + * { margin-top: 28px; }
  section > * + * { margin-top: 12px; }
  h2 { font-size: 21px; color: #0f172a; margin: 6px 0 10px; letter-spacing: -0.015em; }
  h3 { font-size: 14px; margin: 0 0 6px; color: #0f172a; }
  p, li { font-size: 13.5px; color: #334155; margin: 0; }
  ul, ol { padding-left: 20px; margin: 6px 0; }
  li + li { margin-top: 4px; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 28px 0; }
  figure { margin: 18px 0; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; background: #ffffff; break-inside: avoid; }
  figure svg { width: 100%; height: auto; display: block; }
  figcaption { margin-top: 10px; font-size: 12px; color: #475569; line-height: 1.55; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .recessed-well, .bg-slate-50 { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; }
  .border-rose-200 { background: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; padding: 14px; }
  .border-emerald-200 { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 14px; }
  .border-amber-200 { background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 14px; }
  .border-sky-200 { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; padding: 14px; }
  .uppercase { text-transform: uppercase; font-size: 11px; font-weight: 700; color: #0284c7; letter-spacing: 0.06em; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12.5px; border: 1px solid #e2e8f0; }
  th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
  th { background: #f1f5f9; color: #0f172a; font-weight: 700; }
  .font-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  @media (max-width: 640px) { .grid { grid-template-columns: 1fr; } .book { padding: 24px 18px; } }
  @media print { body { background: #fff; padding: 0; } .book { box-shadow: none; border: none; padding: 12px; } }
</style>
</head>
<body>
<div class="book">
  <div class="cover">
    <h1>BLACKMONEY Strategy Playbook</h1>
    <p>Complete Trading Manual — Channels · Peak-to-Bottom Fibonacci · 70% Volume Absorption · XXX Traps · Execution</p>
  </div>
  <article>${articleHtml}</article>
</div>
</body>
</html>`;
}

function buildShareSummaryText(): string {
  return [
    'BLACKMONEY Strategy Playbook — Core Trading Rules',
    '',
    '1. Anchor Main Channel: Identify the completed Peak-to-Bottom wave and lock Fibonacci (Bearish: 100% Peak / 0% Bottom; Bullish: 0% Peak / 100% Bottom).',
    '2. Wait for 23.61% Zone: Trade confirmed candle closes reclaiming/breaking the 23.61% trigger zone (or aligned XXX fake-breakout traps).',
    '3. Verify 70% Volume Absorption: Forming Net Counter-Volume (Green - Red for longs; Red - Green for shorts) must absorb >= 70% of the Main Net Pool for strong health.',
    '4. Watch Golden Climax Bars: Top 5 + Peak/Bottom footprints in Main Channel; Top 3 dynamic climax bars in Forming Channel.',
    '5. Risk & Targets: Stop-loss outside 0% + structural buffer; scale targets at 38.2%, 50%, 61.8%, and 100%.',
  ].join('\n');
}

export function StrategyBookModal({ open, onClose }: StrategyBookModalProps) {
  const [activeChapter, setActiveChapter] = useState<string>('ch-1');
  const [shareCopied, setShareCopied] = useState(false);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const currentIdx = Math.max(
    0,
    CHAPTERS.findIndex((c) => c.id === activeChapter)
  );

  const jumpToChapter = (id: string) => {
    setActiveChapter(id);
    const el = document.getElementById(`book-${id}`);
    if (el && contentScrollRef.current) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleDownload = () => {
    const articleHtml = contentScrollRef.current?.querySelector('article')?.innerHTML ?? '';
    const html = buildDownloadableHtml(articleHtml);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'BLACKMONEY-Strategy-Playbook.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = async () => {
    const shareText = buildShareSummaryText();
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'BLACKMONEY Strategy Playbook',
          text: shareText,
          url: shareUrl,
        });
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2200);
        return;
      } catch {
        // Fall back to clipboard copy if share sheet dismissed or blocked
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText}\n\n${shareUrl}`);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2200);
    } catch {
      // Ignore clipboard permission failure silently
    }
  };

  return (
    <div
      className="strategy-book-overlay fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="BLACKMONEY Strategy Playbook"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="strategy-book-shell w-full max-w-6xl h-[92vh] slab-raised rounded-2xl overflow-hidden flex flex-col bg-white">
        {/* Top Book Toolbar */}
        <header className="strategy-book-chrome px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                  BLACKMONEY Strategy Playbook
                </h1>
                <span className="hidden sm:inline-block text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                  Complete Trading Guide
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                Channels · Peak-to-Bottom Fibonacci · 70% Volume Absorption · XXX Traps · Execution
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleShare()}
              className="tactile-key px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:text-slate-950 flex items-center gap-1.5 cursor-pointer"
              title="Share playbook summary and link"
            >
              {shareCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-sky-600" />
                  <span>Share</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="hidden sm:flex tactile-key px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:text-slate-950 items-center gap-1.5 cursor-pointer"
              title="Print or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>Print / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="tactile-cta px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              title="Download full offline playbook"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Strategy Book"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body: Chapter Index + Book Pages */}
        <div className="strategy-book-body flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Chapter Sidebar */}
          <aside className="strategy-book-chrome md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/60 p-3 overflow-x-auto md:overflow-y-auto">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-2 hidden md:block">
              Table of Contents
            </div>
            <nav className="flex md:flex-col gap-1">
              {CHAPTERS.map((ch) => {
                const isActive = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => jumpToChapter(ch.id)}
                    className={`text-left px-2.5 py-2 rounded-lg transition-all cursor-pointer shrink-0 md:shrink flex items-start gap-2.5 ${
                      isActive
                        ? 'tactile-key text-slate-900 border-sky-500/40'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                    }`}
                  >
                    <span
                      className={`font-mono text-[11px] font-bold mt-0.5 ${
                        isActive ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    >
                      {ch.number}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold leading-snug whitespace-nowrap md:whitespace-normal">
                        {ch.title}
                      </span>
                      <span className="hidden md:block text-[11px] text-slate-500 leading-tight mt-0.5">
                        {ch.subtitle}
                      </span>
                    </span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Editorial Reader Column */}
          <div
            ref={contentScrollRef}
            className="strategy-book-scroll flex-1 overflow-y-auto px-5 sm:px-10 py-7 bg-white scroll-smooth"
          >
            <article className="max-w-3xl mx-auto space-y-12 text-slate-700 leading-relaxed">
              {/* Chapter 1 */}
              <section id="book-ch-1" className="scroll-mt-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 01</span>
                  <span aria-hidden="true">·</span>
                  <span>Philosophy &amp; Core Edge</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  Why This Strategy Works &amp; What Edge It Captures
                </h2>
                <p className="text-sm">
                  Most traders lose money for two predictable reasons: they chase late breakouts after a move is already exhausted, or they try to catch a falling knife before buyers have proven they can absorb the prior selling supply.
                </p>
                <p className="text-sm">
                  The <strong>BLACKMONEY Strategy</strong> solves both problems by refusing to guess. Instead of predicting tops or bottoms early, it waits for the market to finish building a directional wave (the <strong>Main Channel</strong>), anchors a strict <strong>Peak-to-Bottom Fibonacci grid</strong> on that completed wave, and then watches whether live counter-volume absorbs at least <strong>70%</strong> of the prior wave&apos;s net imbalance as price tests the <strong>23.61% Decision Zone</strong>.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="recessed-well rounded-xl p-3.5 space-y-1">
                    <div className="text-xs font-bold text-slate-900">1. Structure First</div>
                    <p className="text-xs text-slate-600">
                      You never draw random trendlines. Every decision anchors to the completed Peak-to-Bottom Main Channel.
                    </p>
                  </div>
                  <div className="recessed-well rounded-xl p-3.5 space-y-1">
                    <div className="text-xs font-bold text-slate-900">2. 23.61% Decision Filter</div>
                    <p className="text-xs text-slate-600">
                      Reclaiming or breaking 23.61% separates dead-cat bounces from real trend rotations with tight stop distance.
                    </p>
                  </div>
                  <div className="recessed-well rounded-xl p-3.5 space-y-1">
                    <div className="text-xs font-bold text-slate-900">3. 70% Net Volume Fuel</div>
                    <p className="text-xs text-slate-600">
                      Price reversals without opposing net volume fail. Reaching ≥ 70% absorption proves institutional commitment.
                    </p>
                  </div>
                  <div className="recessed-well rounded-xl p-3.5 space-y-1">
                    <div className="text-xs font-bold text-slate-900">4. Candle Close Discipline</div>
                    <p className="text-xs text-slate-600">
                      Wicks sweep stops; candle closes reveal truth. Only confirmed closes validate entries, XXX traps, or invalidations.
                    </p>
                  </div>
                </div>
              </section>

              <hr className="border-slate-200" />

              {/* Chapter 2 */}
              <section id="book-ch-2" className="scroll-mt-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 02</span>
                  <span aria-hidden="true">·</span>
                  <span>Market Structure</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  Main Channel vs. Forming Channel
                </h2>
                <p className="text-sm">
                  Every chart is split into two distinct structural windows so you always know what happened in the past versus what is unfolding right now:
                </p>

                <div className="space-y-3 text-sm">
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-1.5">
                    <h3 className="font-bold text-rose-900 text-sm">
                      Main Channel (The Completed Anchor)
                    </h3>
                    <p className="text-xs text-slate-700">
                      The decisive structural wave immediately preceding the current turn. It defines the true <strong>Peak</strong> (highest swing high) and <strong>Bottom</strong> (lowest swing low), framed by parallel upper/lower outer rails and inner reaction rails. Its role is to tell you <em>how much opposing supply or demand exists</em> and where the Fibonacci battleground sits.
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5">
                    <h3 className="font-bold text-emerald-900 text-sm">
                      Forming Channel (The Live Developing Wave)
                    </h3>
                    <p className="text-xs text-slate-700">
                      Starts cleanly on the very next candle after the Main Channel ends—with zero overlap and zero gap. Whether it angles up against a bearish Main Channel (bullish accumulation) or angles down against a bullish Main Channel (distribution), it tracks real-time momentum pushing toward the <strong>23.61% Zone</strong>.
                    </p>
                  </div>
                </div>

                <DiagramChannelsOverview />

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <strong>Reading Channel Touches &amp; Quality:</strong> Look at the touch count (e.g. <em>VALID · 24T</em>). A high number of clean upper and lower rail reactions with strong containment means market participants actively respect those parallel boundaries—making XXX traps and 23.61% breaks far cleaner.
                </div>
              </section>

              <hr className="border-slate-200" />

              {/* Chapter 3 */}
              <section id="book-ch-3" className="scroll-mt-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 03</span>
                  <span aria-hidden="true">·</span>
                  <span>Fibonacci Rules</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  Peak-to-Bottom Fibonacci &amp; The 23.61% Decision Zone
                </h2>
                <p className="text-sm">
                  Unlike generic retracements drawn on arbitrary wicks, BLACKMONEY anchors Fibonacci strictly between the Main Channel&apos;s absolute <strong>Peak</strong> and <strong>Bottom</strong>, following the direction of that Main Channel:
                </p>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                    <thead className="bg-slate-100 text-slate-700 font-semibold">
                      <tr>
                        <th className="p-2.5 text-left">Main Channel</th>
                        <th className="p-2.5 text-left">0% Anchor (Stop Side)</th>
                        <th className="p-2.5 text-left">23.61% Trigger</th>
                        <th className="p-2.5 text-left">100% Full Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="p-2.5 font-semibold text-rose-700">BEARISH</td>
                        <td className="p-2.5">Bottom (Lowest Low)</td>
                        <td className="p-2.5 font-mono">Bottom + 23.61% of Range</td>
                        <td className="p-2.5">Peak (Highest High)</td>
                      </tr>
                      <tr>
                        <td className="p-2.5 font-semibold text-emerald-700">BULLISH</td>
                        <td className="p-2.5">Peak (Highest High)</td>
                        <td className="p-2.5 font-mono">Peak − 23.61% of Range</td>
                        <td className="p-2.5">Bottom (Lowest Low)</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <DiagramFibonacciOrientation />

                <div className="space-y-2 text-sm">
                  <h3 className="font-bold text-slate-900">Why 23.61% Matters Most</h3>
                  <p className="text-xs text-slate-600">
                    The <strong>23.61% Zone</strong> is the first structural threshold past normal consolidation noise. If a bearish wave bounces 10%–18% and fails, it is merely a weak relief bounce. Once a candle closes decisively through the 23.61% Zone with strong net buying volume, trapped shorts start covering and price magnetically steps through <strong>38.2% → 50% → 61.8% → 100%</strong>.
                  </p>
                  <h3 className="font-bold text-slate-900 pt-1">Using Double Fib (Forming Channel Fib)</h3>
                  <p className="text-xs text-slate-600">
                    When the live Forming Channel develops a clear swing of its own, turning on <strong>Forming Channel Fib</strong> lets you see its internal <em>23.61% Break</em> and extension milestones—ideal for timing continuation entries or spotting early pullback support inside an active trend.
                  </p>
                </div>
              </section>

              <hr className="border-slate-200" />

              {/* Chapter 4 */}
              <section id="book-ch-4" className="scroll-mt-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 04</span>
                  <span aria-hidden="true">·</span>
                  <span>Volume &amp; Liquidity</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  Supply &amp; Liquidity Pools, The 70% Law &amp; Golden Volume
                </h2>
                <p className="text-sm">
                  A price move without net volume absorption is a trap. Every candle contains both aggressive buyers (green) and aggressive sellers (red). By separating the Main Channel Pool from the Forming Channel Pool, you can measure whether real fuel supports a breakout.
                </p>

                <DiagramVolumePools />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5">
                    <div className="font-bold text-amber-900">Golden Volume — Main Channel</div>
                    <p className="text-slate-700">
                      Highlights the <strong>Top 5 highest-volume candles</strong> across the Main Channel plus standout high-volume Sell/Buy climax candles located at the <strong>Peak and Bottom</strong>. These mark exact zones where large positions opened or closed.
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5">
                    <div className="font-bold text-amber-900">Golden Volume — Forming Channel</div>
                    <p className="text-slate-700">
                      Marks only the <strong>Top 3 highest-volume candles</strong> inside the live Forming wave so the chart stays clutter-free. Whenever the live candle surges to a new volume record, the Golden highlight shifts immediately to that newest bar.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <strong>How to Trade the 70% Reading:</strong>
                  <ul className="list-disc pl-4 mt-1.5 space-y-1">
                    <li><strong>Under 40% (Early):</strong> Do not rush full size; sellers/buyers from the Main Channel still dominate.</li>
                    <li><strong>40% – 69% (Building):</strong> Momentum is shifting. Watch closely for a 23.61% reclaim or XXX trigger.</li>
                    <li><strong>≥ 70% (Strong Health):</strong> Prior supply or demand is substantially absorbed. High-conviction continuation toward higher Fibonacci targets.</li>
                  </ul>
                </div>
              </section>

              <hr className="border-slate-200" />

              {/* Chapter 5 */}
              <section id="book-ch-5" className="scroll-mt-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 05</span>
                  <span aria-hidden="true">·</span>
                  <span>Trap Recognition</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  XXX Fake Breakouts &amp; Candle Close Discipline
                </h2>
                <p className="text-sm">
                  Channel boundaries are liquidity magnets. Market makers routinely push price slightly beyond a well-watched rail to trigger stop-losses and lure breakout traders onto the wrong side before snapping price back inside. That trap is called an <strong>XXX Fake Breakout</strong>.
                </p>

                <DiagramXXXPatterns />

                <div className="space-y-2 text-xs text-slate-600">
                  <p>
                    <strong>1. Bullish XXX Reversal:</strong> Inside a Bearish or lower channel boundary, a candle body closes <em>below</em> support, tempting panic shorts. Within 1 to 6 candles, buyers slam price back <em>above</em> the boundary and close inside. If volume confirms and price pushes into 23.61%, expect a sharp upward squeeze.
                  </p>
                  <p>
                    <strong>2. Bearish XXX Reversal:</strong> Near an upper resistance rail, a candle body closes <em>above</em> resistance, tempting FOMO buyers. Within 1 to 6 candles, sellers push price back <em>below</em> resistance and close inside—warning of downside rotation.
                  </p>
                </div>
              </section>

              <hr className="border-slate-200" />

              {/* Chapter 6 */}
              <section id="book-ch-6" className="scroll-mt-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 06</span>
                  <span aria-hidden="true">·</span>
                  <span>Timeframe Alignment</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  Long-Term Swing vs. Short-Term Execution
                </h2>
                <p className="text-sm">
                  Never judge a trade from a single timeframe in isolation. Always pair a higher-timeframe map with a lower-timeframe trigger using the two built-in trading modes:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                    <div className="font-bold text-slate-900 text-sm">Long-Term Mode (1D · 4H · 1H)</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      <li><strong>1D:</strong> Defines the macro Main Channel &amp; multi-week bias.</li>
                      <li><strong>4H:</strong> Primary structural setup &amp; 70% pool verification.</li>
                      <li><strong>1H:</strong> Precision entry close inside the 23.61% Zone.</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                    <div className="font-bold text-slate-900 text-sm">Short-Term Mode (15M · 5M · 1M)</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      <li><strong>15M:</strong> Defines intraday trend &amp; key liquidity levels.</li>
                      <li><strong>5M:</strong> Shows live Forming Channel &amp; XXX traps.</li>
                      <li><strong>1M:</strong> Exact micro-close trigger for tight stop placement.</li>
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 text-xs text-slate-700">
                  <strong>Using the 6-Timeframe Summary Matrix:</strong> Before placing a trade, glance across all 6 rows (1D down to 1M). When your target direction matches the higher timeframes AND shows ≥ 70% Forming Pool health on your setup timeframe, odds are strongly on your side. If higher timeframes show opposite bearish pressure, reduce size or wait.
                </div>
              </section>

              <hr className="border-slate-200" />

              {/* Chapter 7 */}
              <section id="book-ch-7" className="scroll-mt-6 space-y-4 pb-4">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-sky-600 uppercase tracking-wider">
                  <span>Chapter 07</span>
                  <span aria-hidden="true">·</span>
                  <span>Execution Playbook</span>
                </div>
                <h2 className="font-display font-bold text-2xl text-slate-900 tracking-tight">
                  When to Enter, Targets, Stop-Loss &amp; Invalidation Rules
                </h2>

                <DiagramTradeBlueprint />

                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5">
                    <div className="font-bold text-emerald-900 text-sm">
                      Pre-Trade 5-Point Checklist (Before Every Entry)
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-700">
                      <li><strong>Verdict Status:</strong> Prefer <strong>CONFIRMED</strong> setups. Treat <strong>FORMING</strong> setups as watchlist alerts until the candle closes.</li>
                      <li><strong>23.61% Zone Position:</strong> Confirm a closed candle reclaimed (Long) or broke (Short) the 23.61% line—or printed a validated XXX trap.</li>
                      <li><strong>Pool Health:</strong> Verify Forming Net Counter-Volume is approaching or above <strong>70%</strong> of the Main Net Pool.</li>
                      <li><strong>Stop-Loss Placement:</strong> Place your stop strictly beyond the <strong>0% Extreme</strong> plus a buffer—never move your stop further away if price turns against you.</li>
                      <li><strong>Profit Scaling Plan:</strong> Lock partial gains at <strong>38.2%</strong> (and move stop to entry), scale more at <strong>50%</strong> and <strong>61.8%</strong>, and trail the final portion to <strong>100%</strong>.</li>
                    </ol>
                  </div>

                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-1">
                    <div className="font-bold text-rose-900 text-sm">
                      Strict Invalidation Rule — Protect Capital First
                    </div>
                    <p className="text-slate-700">
                      If a confirmed candle closes back across the 23.61% zone against your trade direction (verdict flips to <strong>INVALIDATED</strong>), exit immediately without hesitation. Preserving capital on invalidated setups ensures you are ready for the next A+ setup.
                    </p>
                  </div>
                </div>
              </section>
            </article>
          </div>
        </div>

        {/* Footer Navigation Bar */}
        <footer className="strategy-book-chrome px-4 sm:px-6 py-2.5 border-t border-slate-200 bg-slate-50/90 flex items-center justify-between gap-3 shrink-0 text-xs">
          <button
            type="button"
            disabled={currentIdx <= 0}
            onClick={() => jumpToChapter(CHAPTERS[Math.max(0, currentIdx - 1)].id)}
            className="tactile-key px-3 py-1.5 rounded-lg text-slate-700 font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </button>

          <span className="font-mono text-[11px] text-slate-500">
            Chapter {CHAPTERS[currentIdx]?.number} of {CHAPTERS.length} · {CHAPTERS[currentIdx]?.title}
          </span>

          <button
            type="button"
            disabled={currentIdx >= CHAPTERS.length - 1}
            onClick={() => jumpToChapter(CHAPTERS[Math.min(CHAPTERS.length - 1, currentIdx + 1)].id)}
            className="tactile-key px-3 py-1.5 rounded-lg text-slate-700 font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </footer>
      </div>
    </div>
  );
}
