import type { GuideDiagramId } from './types';

function wrapSvg(viewBox: string, title: string, inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${title}" style="width:100%;height:auto;display:block;border-radius:8px;">${inner}</svg>`;
}

function getInnerSvg(id: GuideDiagramId): { viewBox: string; title: string; inner: string } {
  switch (id) {
    case 'platform-map':
      return {
        viewBox: '0 0 720 340',
        title: 'BLACKMONEY Applied Workspace Map',
        inner: `
          <rect width="720" height="340" rx="10" fill="#0B0E11"/>
          <!-- Top Bar -->
          <rect x="18" y="16" width="684" height="34" rx="7" fill="#14181F" stroke="#2B3139"/>
          <text x="32" y="37" fill="#EAECEF" font-family="system-ui,sans-serif" font-size="13" font-weight="700">BLACK<tspan fill="#F0B90B">MONEY</tspan></text>
          <text x="148" y="37" fill="#848E9C" font-family="monospace" font-size="10">Markets Drawer · Timeframe · Analyze · Overlays · View Full · Book</text>

          <!-- Chart Desk -->
          <rect x="18" y="60" width="440" height="196" rx="8" fill="#FFFFFF" stroke="#2B3139"/>
          <rect x="18" y="60" width="440" height="26" rx="8" fill="#F8FAFC"/>
          <text x="30" y="77" fill="#0F172A" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700">ETH/USDT · 15M · Analyze / Re-Analyze</text>
          <path d="M 38 110 L 380 185" stroke="#D92D4B" stroke-width="2"/>
          <path d="M 38 148 L 380 222" stroke="#D92D4B" stroke-width="2"/>
          <polygon points="38,110 380,185 380,222 38,148" fill="#D92D4B" fill-opacity="0.08"/>
          <path d="M 240 198 L 395 162" stroke="#0B9D68" stroke-width="1.5" stroke-dasharray="4 3"/>
          <path d="M 240 220 L 395 184" stroke="#0B9D68" stroke-width="1.5" stroke-dasharray="4 3"/>
          <line x1="38" y1="168" x2="405" y2="168" stroke="#D97706" stroke-width="1.2" stroke-dasharray="4 3"/>
          <rect x="405" y="160" width="46" height="15" rx="2" fill="#D97706"/>
          <text x="428" y="170.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="8.5" font-weight="700">Entry</text>
          <text x="32" y="244" fill="#64748B" font-family="system-ui,sans-serif" font-size="9">White Chart Stage · Channels, Key Levels, Volume &amp; Signals</text>

          <!-- Right Column: Decision & Calculator -->
          <rect x="468" y="60" width="234" height="94" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="482" y="80" fill="#F0B90B" font-family="monospace" font-size="10" font-weight="700">DECISION &amp; POOL DESK</text>
          <text x="482" y="99" fill="#EAECEF" font-family="system-ui,sans-serif" font-size="11" font-weight="700">Verdict · Entry · Target · Stop</text>
          <text x="482" y="117" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10">01–03 Step Action Plan</text>
          <rect x="482" y="128" width="206" height="7" rx="3" fill="#0B0E11" stroke="#2B3139"/>
          <rect x="482" y="128" width="144" height="7" rx="3" fill="#0ECB81"/>
          <text x="482" y="146" fill="#848E9C" font-family="monospace" font-size="9">Pool Health Bar + Count Live</text>

          <rect x="468" y="164" width="234" height="92" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="482" y="184" fill="#F0B90B" font-family="monospace" font-size="10" font-weight="700">POSITION CALCULATOR</text>
          <text x="482" y="203" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10">Strategy Rules / Live Price Toggle</text>
          <text x="482" y="220" fill="#0ECB81" font-family="monospace" font-size="10">Est. Profit · Max Loss · R:R</text>
          <text x="482" y="237" fill="#F6465D" font-family="monospace" font-size="10">Isolated Liquidation Guardrail</text>

          <!-- Bottom Row: Structure & Navigation -->
          <rect x="18" y="266" width="440" height="56" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="32" y="286" fill="#F0B90B" font-family="monospace" font-size="10" font-weight="700">STRUCTURE BAR</text>
          <text x="32" y="305" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10.5">Timeframe · Live/Closed Candle · Main → Forming · MTF Alignment · True Price Position</text>

          <rect x="468" y="266" width="234" height="56" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="482" y="286" fill="#F0B90B" font-family="monospace" font-size="10" font-weight="700">WORKSPACES</text>
          <text x="482" y="305" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10">Chart &amp; Desk · Opportunities · History</text>
        `,
      };

    case 'chart-structure':
      return {
        viewBox: '0 0 720 340',
        title: 'Reading Dual Channels and Key Levels on the White Chart',
        inner: `
          <rect width="720" height="340" rx="10" fill="#FFFFFF" stroke="#CBD5E1"/>
          <!-- Grid -->
          <g stroke="#F1F5F9" stroke-width="1">
            <line x1="20" y1="65" x2="620" y2="65"/>
            <line x1="20" y1="130" x2="620" y2="130"/>
            <line x1="20" y1="195" x2="620" y2="195"/>
            <line x1="20" y1="260" x2="620" y2="260"/>
          </g>
          <!-- Main Bearish Channel -->
          <polygon points="60,58 550,192 550,275 60,141" fill="#E11D48" fill-opacity="0.08"/>
          <line x1="60" y1="58" x2="550" y2="192" stroke="#D92D4B" stroke-width="2.6"/>
          <line x1="60" y1="141" x2="550" y2="275" stroke="#D92D4B" stroke-width="2.6"/>
          <line x1="60" y1="99" x2="550" y2="233" stroke="#E11D48" stroke-width="1" stroke-dasharray="3 4"/>

          <!-- Peak & Low Reference Lines -->
          <line x1="40" y1="58" x2="615" y2="58" stroke="#9333EA" stroke-width="1.2"/>
          <rect x="615" y="49" width="84" height="18" rx="3" fill="#9333EA"/>
          <text x="657" y="61.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Peak (Top)</text>

          <line x1="40" y1="256" x2="615" y2="256" stroke="#0284C7" stroke-width="1.2"/>
          <rect x="615" y="247" width="84" height="18" rx="3" fill="#0284C7"/>
          <text x="657" y="259.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Low (Bottom)</text>

          <!-- Entry & Stop Lines -->
          <line x1="40" y1="184" x2="615" y2="184" stroke="#D97706" stroke-width="1.4" stroke-dasharray="5 3"/>
          <rect x="615" y="175" width="84" height="18" rx="3" fill="#D97706"/>
          <text x="657" y="187.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Main Entry</text>

          <line x1="40" y1="158" x2="615" y2="158" stroke="#DC2626" stroke-width="1.2" stroke-dasharray="4 3"/>
          <rect x="615" y="149" width="84" height="18" rx="3" fill="#DC2626"/>
          <text x="657" y="161.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Stop Level</text>

          <!-- Forming Counter Channel -->
          <polygon points="390,232 585,180 585,220 390,256" fill="#059669" fill-opacity="0.1"/>
          <line x1="390" y1="232" x2="585" y2="180" stroke="#059669" stroke-width="2" stroke-dasharray="5 3"/>
          <line x1="390" y1="256" x2="585" y2="220" stroke="#059669" stroke-width="2" stroke-dasharray="5 3"/>

          <!-- Form Target Line -->
          <line x1="390" y1="220" x2="615" y2="220" stroke="#B45309" stroke-width="1.3" stroke-dasharray="3 3"/>
          <rect x="615" y="211" width="84" height="18" rx="3" fill="#B45309"/>
          <text x="657" y="223.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Form Target</text>

          <!-- Touch Markers T -->
          <circle cx="170" cy="171" r="4.5" fill="#0284C7"/><text x="170" y="187" text-anchor="middle" fill="#0284C7" font-family="monospace" font-size="10" font-weight="700">T</text>
          <circle cx="315" cy="128" r="4.5" fill="#0284C7"/><text x="315" y="119" text-anchor="middle" fill="#0284C7" font-family="monospace" font-size="10" font-weight="700">T</text>
          <circle cx="390" cy="244" r="4.5" fill="#F59E0B"/>
          <text x="390" y="272" text-anchor="middle" fill="#0284C7" font-family="monospace" font-size="9.5" font-weight="700">Live Start</text>

          <!-- Golden Volume Bars -->
          <rect x="372" y="286" width="5" height="36" fill="#F59E0B"/>
          <rect x="380" y="294" width="5" height="28" fill="#F59E0B"/>
          <rect x="388" y="301" width="5" height="21" fill="#059669"/>
          <rect x="396" y="307" width="5" height="15" fill="#DC2626"/>
          <text x="372" y="280" fill="#B45309" font-family="monospace" font-size="9" font-weight="700">Gold Vol</text>

          <!-- Callouts -->
          <rect x="60" y="24" width="136" height="22" rx="4" fill="#FFF1F2" stroke="#FDA4AF"/>
          <text x="128" y="38.5" text-anchor="middle" fill="#BE123C" font-family="monospace" font-size="9.5" font-weight="700">MAIN · BEARISH</text>

          <rect x="405" y="138" width="152" height="20" rx="4" fill="#ECFDF5" stroke="#6EE7B7"/>
          <text x="481" y="151.5" text-anchor="middle" fill="#047857" font-family="monospace" font-size="9" font-weight="700">FORMING COUNTER CHANNEL</text>
        `,
      };

    case 'volume-pool-guide':
      return {
        viewBox: '0 0 720 300',
        title: 'Volume Pool Health Bar and Count Live Workflow',
        inner: `
          <rect width="720" height="300" rx="10" fill="#0B0E11"/>
          <rect x="20" y="18" width="328" height="122" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="36" y="40" fill="#EAECEF" font-family="system-ui,sans-serif" font-size="12" font-weight="700">Main Supply / Demand Pool</text>
          <text x="36" y="60" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10.5">Measures total Buy vs Sell dominance across the</text>
          <text x="36" y="76" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10.5">completed Main Channel wave.</text>
          <rect x="36" y="96" width="296" height="10" rx="5" fill="#F6465D"/>
          <rect x="36" y="96" width="118" height="10" rx="5" fill="#0ECB81"/>
          <text x="36" y="123" fill="#0ECB81" font-family="monospace" font-size="10">Buy Share</text>
          <text x="276" y="123" fill="#F6465D" font-family="monospace" font-size="10">Sell Share</text>

          <rect x="372" y="18" width="328" height="122" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="388" y="40" fill="#EAECEF" font-family="system-ui,sans-serif" font-size="12" font-weight="700">Forming Pool Health &amp; Count Live</text>
          <text x="388" y="60" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10.5">Tracks whether new counter-candles are overtaking</text>
          <text x="388" y="76" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="10.5">the Main wave. Click Count Live as candles form.</text>
          <rect x="564" y="92" width="118" height="28" rx="6" fill="#252B34" stroke="#F0B90B"/>
          <text x="623" y="110" text-anchor="middle" fill="#F0B90B" font-family="system-ui,sans-serif" font-size="11" font-weight="700">Count Live</text>

          <!-- Progress Bar Zones -->
          <rect x="20" y="156" width="680" height="124" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="38" y="180" fill="#F0B90B" font-family="monospace" font-size="10.5" font-weight="700">HOW TO READ THE FORMING POOL PROGRESS BAR</text>

          <rect x="38" y="196" width="194" height="14" rx="3" fill="#F6465D"/>
          <rect x="234" y="196" width="256" height="14" rx="3" fill="#F0B90B"/>
          <rect x="492" y="196" width="190" height="14" rx="3" fill="#0ECB81"/>
          <line x1="233" y1="190" x2="233" y2="218" stroke="#F7931A" stroke-width="2"/>
          <line x1="491" y1="190" x2="491" y2="218" stroke="#FFFFFF" stroke-width="2"/>

          <text x="135" y="236" text-anchor="middle" fill="#F6465D" font-family="monospace" font-size="10.5" font-weight="700">0% – 30% · DRAINED</text>
          <text x="135" y="254" text-anchor="middle" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="9.5">Counter buyers/sellers weak</text>
          <text x="135" y="268" text-anchor="middle" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="9.5">Watch or Risky Counter Trade</text>

          <text x="362" y="236" text-anchor="middle" fill="#F0B90B" font-family="monospace" font-size="10.5" font-weight="700">30% – 70% · BUILDING</text>
          <text x="362" y="254" text-anchor="middle" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="9.5">Pressure holding &amp; building</text>
          <text x="362" y="268" text-anchor="middle" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="9.5">Wait for 70% threshold</text>

          <text x="587" y="236" text-anchor="middle" fill="#0ECB81" font-family="monospace" font-size="10.5" font-weight="700">70%+ · CONFIRMED</text>
          <text x="587" y="254" text-anchor="middle" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="9.5">Pool confirmation met</text>
          <text x="587" y="268" text-anchor="middle" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="9.5">Full LONG / SHORT alignment</text>
        `,
      };

    case 'trap-vs-close':
      return {
        viewBox: '0 0 720 270',
        title: 'Trap Wick Sweep vs Confirmed Candle Close',
        inner: `
          <rect width="720" height="270" rx="10" fill="#0B0E11"/>
          <!-- Left Card: Trap Wick -->
          <rect x="20" y="18" width="330" height="234" rx="8" fill="#FFFFFF" stroke="#E2E8F0"/>
          <text x="38" y="42" fill="#BE123C" font-family="monospace" font-size="10.5" font-weight="700">TRAP / WICK SWEEP (WAIT OR AVOID)</text>
          <line x1="38" y1="115" x2="332" y2="115" stroke="#D97706" stroke-width="1.8" stroke-dasharray="5 3"/>
          <text x="275" y="108" fill="#B45309" font-family="monospace" font-size="9.5" font-weight="700">Trigger Level</text>
          <rect x="84" y="138" width="22" height="44" fill="#DC2626"/>
          <rect x="128" y="128" width="22" height="32" fill="#059669"/>
          <!-- Wick Sweep Candle -->
          <line x1="183" y1="68" x2="183" y2="164" stroke="#DC2626" stroke-width="2.5"/>
          <rect x="172" y="122" width="22" height="34" fill="#DC2626"/>
          <text x="183" y="60" text-anchor="middle" fill="#BE123C" font-family="monospace" font-size="10" font-weight="700">XXX Wick</text>
          <rect x="216" y="136" width="22" height="42" fill="#DC2626"/>
          <text x="38" y="218" fill="#0F172A" font-family="system-ui,sans-serif" font-size="11" font-weight="700">Wick spikes past trigger, body closes inside</text>
          <text x="38" y="236" fill="#475569" font-family="system-ui,sans-serif" font-size="10">Awaiting Candle Close · Avoid chasing breakout traps</text>

          <!-- Right Card: Confirmed Break -->
          <rect x="370" y="18" width="330" height="234" rx="8" fill="#FFFFFF" stroke="#E2E8F0"/>
          <text x="388" y="42" fill="#047857" font-family="monospace" font-size="10.5" font-weight="700">TRIGGER CONFIRMED (VALID BREAK)</text>
          <line x1="388" y1="138" x2="682" y2="138" stroke="#D97706" stroke-width="1.8" stroke-dasharray="5 3"/>
          <text x="625" y="131" fill="#B45309" font-family="monospace" font-size="9.5" font-weight="700">Trigger Level</text>
          <rect x="434" y="148" width="22" height="34" fill="#059669"/>
          <rect x="478" y="122" width="22" height="26" fill="#059669"/>
          <!-- Full Body Close Beyond -->
          <line x1="533" y1="74" x2="533" y2="128" stroke="#059669" stroke-width="2.5"/>
          <rect x="522" y="84" width="22" height="36" fill="#059669"/>
          <rect x="566" y="66" width="22" height="28" fill="#059669"/>
          <text x="533" y="66" text-anchor="middle" fill="#047857" font-family="monospace" font-size="10" font-weight="700">Body Close</text>
          <text x="388" y="218" fill="#0F172A" font-family="system-ui,sans-serif" font-size="11" font-weight="700">Full candle closes beyond Entry + Pool confirms</text>
          <text x="388" y="236" fill="#475569" font-family="system-ui,sans-serif" font-size="10">Trigger Confirmed · Validated LONG or SHORT setup</text>
        `,
      };

    case 'risky-counter-play':
      return {
        viewBox: '0 0 720 290',
        title: 'Executing Risky Counter-Trend Trades Inside the Forming Channel',
        inner: `
          <rect width="720" height="290" rx="10" fill="#FFFFFF" stroke="#CBD5E1"/>
          <text x="28" y="34" fill="#0F172A" font-family="system-ui,sans-serif" font-size="12" font-weight="700">Example: RISKY SHORT Inside a Main Bearish Structure</text>

          <!-- Reference Levels -->
          <line x1="28" y1="72" x2="565" y2="72" stroke="#DC2626" stroke-width="1.6" stroke-dasharray="5 3"/>
          <rect x="572" y="62" width="124" height="20" rx="3" fill="#DC2626"/>
          <text x="634" y="75.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Stop (Above Entry)</text>

          <line x1="28" y1="112" x2="565" y2="112" stroke="#D97706" stroke-width="1.6" stroke-dasharray="5 3"/>
          <rect x="572" y="102" width="124" height="20" rx="3" fill="#D97706"/>
          <text x="634" y="115.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Main Entry Level</text>

          <line x1="28" y1="142" x2="565" y2="142" stroke="#0F172A" stroke-width="1.6"/>
          <rect x="572" y="132" width="124" height="20" rx="3" fill="#0F172A"/>
          <text x="634" y="145.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Form Short Entry</text>

          <line x1="28" y1="212" x2="565" y2="212" stroke="#B45309" stroke-width="1.6" stroke-dasharray="4 3"/>
          <rect x="572" y="202" width="124" height="20" rx="3" fill="#B45309"/>
          <text x="634" y="215.5" text-anchor="middle" fill="#FFFFFF" font-family="monospace" font-size="9.5" font-weight="700">Form Target (Exit)</text>

          <!-- Forming Channel & Arrow -->
          <line x1="120" y1="176" x2="470" y2="118" stroke="#059669" stroke-width="1.8" stroke-dasharray="4 3"/>
          <line x1="120" y1="226" x2="470" y2="168" stroke="#059669" stroke-width="1.8" stroke-dasharray="4 3"/>
          <path d="M 385 142 L 485 204" stroke="#DC2626" stroke-width="3" fill="none"/>
          <polygon points="485,204 472,202 480,192" fill="#DC2626"/>
          <text x="415" y="160" fill="#DC2626" font-family="monospace" font-size="10.5" font-weight="700">RISKY SHORT</text>

          <rect x="28" y="242" width="668" height="32" rx="6" fill="#FEF3C7" stroke="#F59E0B"/>
          <text x="44" y="262" fill="#92400E" font-family="system-ui,sans-serif" font-size="10.5" font-weight="600">Rule: Reduced size · Exit at Form Target · Never hold if Forming Pool strengthens toward confirmation.</text>
        `,
      };

    case 'calculator-risk':
      return {
        viewBox: '0 0 720 260',
        title: 'Position Calculator & Isolated Liquidation Guardrail',
        inner: `
          <rect width="720" height="260" rx="10" fill="#0B0E11"/>
          <rect x="20" y="18" width="680" height="62" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="36" y="42" fill="#F0B90B" font-family="monospace" font-size="10.5" font-weight="700">1. AUTO-FILLED INPUTS (STRATEGY RULES OR LIVE PRICE)</text>
          <text x="36" y="62" fill="#B7BDC6" font-family="system-ui,sans-serif" font-size="11">Direction (Long/Short), Entry, Target, and Stop-Loss fill automatically from the active signal.</text>

          <!-- Price Safety Scale -->
          <rect x="20" y="96" width="680" height="144" rx="8" fill="#14181F" stroke="#2B3139"/>
          <text x="36" y="120" fill="#F0B90B" font-family="monospace" font-size="10.5" font-weight="700">2. SAFE ORDER OF LEVELS (LONG EXAMPLE — REVERSE FOR SHORT)</text>

          <line x1="56" y1="162" x2="664" y2="162" stroke="#2B3139" stroke-width="4" stroke-linecap="round"/>
          <circle cx="96" cy="162" r="7" fill="#F6465D"/>
          <circle cx="246" cy="162" r="7" fill="#F7931A"/>
          <circle cx="426" cy="162" r="7" fill="#EAECEF"/>
          <circle cx="614" cy="162" r="7" fill="#0ECB81"/>

          <text x="96" y="188" text-anchor="middle" fill="#F6465D" font-family="monospace" font-size="10" font-weight="700">LIQUIDATION</text>
          <text x="96" y="204" text-anchor="middle" fill="#848E9C" font-family="system-ui,sans-serif" font-size="9.5">Must sit far outside Stop</text>

          <text x="246" y="188" text-anchor="middle" fill="#F7931A" font-family="monospace" font-size="10" font-weight="700">STOP-LOSS</text>
          <text x="246" y="204" text-anchor="middle" fill="#848E9C" font-family="system-ui,sans-serif" font-size="9.5">Hits before Liquidation</text>

          <text x="426" y="188" text-anchor="middle" fill="#EAECEF" font-family="monospace" font-size="10" font-weight="700">ENTRY</text>
          <text x="426" y="204" text-anchor="middle" fill="#848E9C" font-family="system-ui,sans-serif" font-size="9.5">Strategy or Live Price</text>

          <text x="614" y="188" text-anchor="middle" fill="#0ECB81" font-family="monospace" font-size="10" font-weight="700">TARGET</text>
          <text x="614" y="204" text-anchor="middle" fill="#848E9C" font-family="system-ui,sans-serif" font-size="9.5">Check R:R >= 1.5</text>

          <text x="36" y="226" fill="#FCD535" font-family="system-ui,sans-serif" font-size="10">Warning: If Leverage is too high and Liquidation sits inside your Stop-Loss, lower Leverage immediately.</text>
        `,
      };
  }
}

export function getDiagramSvgMarkup(id: GuideDiagramId): string {
  const { viewBox, title, inner } = getInnerSvg(id);
  return wrapSvg(viewBox, title, inner);
}

export function GuideDiagram({
  id,
  caption,
}: {
  id: GuideDiagramId;
  caption?: string;
}) {
  return (
    <figure className="rounded-xl border border-[#2B3139] bg-[#10141B] p-3.5 space-y-2.5">
      {id === 'platform-map' && (
        <svg viewBox="0 0 720 340" className="w-full h-auto rounded-lg block" role="img" aria-label="BLACKMONEY Applied Workspace Map">
          <rect width="720" height="340" rx="10" fill="#0B0E11" />
          <rect x="18" y="16" width="684" height="34" rx="7" fill="#14181F" stroke="#2B3139" />
          <text x="32" y="37" fill="#EAECEF" fontSize="13" fontWeight="700">
            BLACK<tspan fill="#F0B90B">MONEY</tspan>
          </text>
          <text x="148" y="37" fill="#848E9C" fontSize="10" fontFamily="monospace">
            Markets Drawer · Timeframe · Analyze · Overlays · View Full · Book
          </text>

          <rect x="18" y="60" width="440" height="196" rx="8" fill="#FFFFFF" stroke="#2B3139" />
          <rect x="18" y="60" width="440" height="26" rx="8" fill="#F8FAFC" />
          <text x="30" y="77" fill="#0F172A" fontSize="10.5" fontWeight="700">
            ETH/USDT · 15M · Analyze / Re-Analyze
          </text>
          <path d="M 38 110 L 380 185" stroke="#D92D4B" strokeWidth="2" />
          <path d="M 38 148 L 380 222" stroke="#D92D4B" strokeWidth="2" />
          <polygon points="38,110 380,185 380,222 38,148" fill="#D92D4B" fillOpacity="0.08" />
          <path d="M 240 198 L 395 162" stroke="#0B9D68" strokeWidth="1.5" strokeDasharray="4 3" />
          <path d="M 240 220 L 395 184" stroke="#0B9D68" strokeWidth="1.5" strokeDasharray="4 3" />
          <line x1="38" y1="168" x2="405" y2="168" stroke="#D97706" strokeWidth="1.2" strokeDasharray="4 3" />
          <rect x="405" y="160" width="46" height="15" rx="2" fill="#D97706" />
          <text x="428" y="170.5" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontFamily="monospace" fontWeight="700">
            Entry
          </text>
          <text x="32" y="244" fill="#64748B" fontSize="9">
            White Chart Stage · Channels, Key Levels, Volume &amp; Signals
          </text>

          <rect x="468" y="60" width="234" height="94" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="482" y="80" fill="#F0B90B" fontSize="10" fontFamily="monospace" fontWeight="700">
            DECISION &amp; POOL DESK
          </text>
          <text x="482" y="99" fill="#EAECEF" fontSize="11" fontWeight="700">
            Verdict · Entry · Target · Stop
          </text>
          <text x="482" y="117" fill="#B7BDC6" fontSize="10">
            01–03 Step Action Plan
          </text>
          <rect x="482" y="128" width="206" height="7" rx="3" fill="#0B0E11" stroke="#2B3139" />
          <rect x="482" y="128" width="144" height="7" rx="3" fill="#0ECB81" />
          <text x="482" y="146" fill="#848E9C" fontSize="9" fontFamily="monospace">
            Pool Health Bar + Count Live
          </text>

          <rect x="468" y="164" width="234" height="92" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="482" y="184" fill="#F0B90B" fontSize="10" fontFamily="monospace" fontWeight="700">
            POSITION CALCULATOR
          </text>
          <text x="482" y="203" fill="#B7BDC6" fontSize="10">
            Strategy Rules / Live Price Toggle
          </text>
          <text x="482" y="220" fill="#0ECB81" fontSize="10" fontFamily="monospace">
            Est. Profit · Max Loss · R:R
          </text>
          <text x="482" y="237" fill="#F6465D" fontSize="10" fontFamily="monospace">
            Isolated Liquidation Guardrail
          </text>

          <rect x="18" y="266" width="440" height="56" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="32" y="286" fill="#F0B90B" fontSize="10" fontFamily="monospace" fontWeight="700">
            STRUCTURE BAR
          </text>
          <text x="32" y="305" fill="#B7BDC6" fontSize="10.5">
            Timeframe · Live/Closed Candle · Main → Forming · Alignment · Price Position
          </text>

          <rect x="468" y="266" width="234" height="56" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="482" y="286" fill="#F0B90B" fontSize="10" fontFamily="monospace" fontWeight="700">
            WORKSPACES
          </text>
          <text x="482" y="305" fill="#B7BDC6" fontSize="10">
            Chart &amp; Desk · Opportunities · History
          </text>
        </svg>
      )}

      {id === 'chart-structure' && (
        <svg viewBox="0 0 720 340" className="w-full h-auto rounded-lg block" role="img" aria-label="Reading Dual Channels and Key Levels on the White Chart">
          <rect width="720" height="340" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
          <g stroke="#F1F5F9" strokeWidth="1">
            <line x1="20" y1="65" x2="620" y2="65" />
            <line x1="20" y1="130" x2="620" y2="130" />
            <line x1="20" y1="195" x2="620" y2="195" />
            <line x1="20" y1="260" x2="620" y2="260" />
          </g>
          <polygon points="60,58 550,192 550,275 60,141" fill="#E11D48" fillOpacity="0.08" />
          <line x1="60" y1="58" x2="550" y2="192" stroke="#D92D4B" strokeWidth="2.6" />
          <line x1="60" y1="141" x2="550" y2="275" stroke="#D92D4B" strokeWidth="2.6" />
          <line x1="60" y1="99" x2="550" y2="233" stroke="#E11D48" strokeWidth="1" strokeDasharray="3 4" />

          <line x1="40" y1="58" x2="615" y2="58" stroke="#9333EA" strokeWidth="1.2" />
          <rect x="615" y="49" width="84" height="18" rx="3" fill="#9333EA" />
          <text x="657" y="61.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Peak (Top)
          </text>

          <line x1="40" y1="256" x2="615" y2="256" stroke="#0284C7" strokeWidth="1.2" />
          <rect x="615" y="247" width="84" height="18" rx="3" fill="#0284C7" />
          <text x="657" y="259.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Low (Bottom)
          </text>

          <line x1="40" y1="184" x2="615" y2="184" stroke="#D97706" strokeWidth="1.4" strokeDasharray="5 3" />
          <rect x="615" y="175" width="84" height="18" rx="3" fill="#D97706" />
          <text x="657" y="187.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Main Entry
          </text>

          <line x1="40" y1="158" x2="615" y2="158" stroke="#DC2626" strokeWidth="1.2" strokeDasharray="4 3" />
          <rect x="615" y="149" width="84" height="18" rx="3" fill="#DC2626" />
          <text x="657" y="161.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Stop Level
          </text>

          <polygon points="390,232 585,180 585,220 390,256" fill="#059669" fillOpacity="0.1" />
          <line x1="390" y1="232" x2="585" y2="180" stroke="#059669" strokeWidth="2" strokeDasharray="5 3" />
          <line x1="390" y1="256" x2="585" y2="220" stroke="#059669" strokeWidth="2" strokeDasharray="5 3" />

          <line x1="390" y1="220" x2="615" y2="220" stroke="#B45309" strokeWidth="1.3" strokeDasharray="3 3" />
          <rect x="615" y="211" width="84" height="18" rx="3" fill="#B45309" />
          <text x="657" y="223.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Form Target
          </text>

          <circle cx="170" cy="171" r="4.5" fill="#0284C7" />
          <text x="170" y="187" textAnchor="middle" fill="#0284C7" fontSize="10" fontFamily="monospace" fontWeight="700">T</text>
          <circle cx="315" cy="128" r="4.5" fill="#0284C7" />
          <text x="315" y="119" textAnchor="middle" fill="#0284C7" fontSize="10" fontFamily="monospace" fontWeight="700">T</text>
          <circle cx="390" cy="244" r="4.5" fill="#F59E0B" />
          <text x="390" y="272" textAnchor="middle" fill="#0284C7" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Live Start
          </text>

          <rect x="372" y="286" width="5" height="36" fill="#F59E0B" />
          <rect x="380" y="294" width="5" height="28" fill="#F59E0B" />
          <rect x="388" y="301" width="5" height="21" fill="#059669" />
          <rect x="396" y="307" width="5" height="15" fill="#DC2626" />
          <text x="372" y="280" fill="#B45309" fontSize="9" fontFamily="monospace" fontWeight="700">
            Gold Vol
          </text>

          <rect x="60" y="24" width="136" height="22" rx="4" fill="#FFF1F2" stroke="#FDA4AF" />
          <text x="128" y="38.5" textAnchor="middle" fill="#BE123C" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            MAIN · BEARISH
          </text>

          <rect x="405" y="138" width="152" height="20" rx="4" fill="#ECFDF5" stroke="#6EE7B7" />
          <text x="481" y="151.5" textAnchor="middle" fill="#047857" fontSize="9" fontFamily="monospace" fontWeight="700">
            FORMING COUNTER CHANNEL
          </text>
        </svg>
      )}

      {id === 'volume-pool-guide' && (
        <svg viewBox="0 0 720 300" className="w-full h-auto rounded-lg block" role="img" aria-label="Volume Pool Health Bar and Count Live Workflow">
          <rect width="720" height="300" rx="10" fill="#0B0E11" />
          <rect x="20" y="18" width="328" height="122" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="36" y="40" fill="#EAECEF" fontSize="12" fontWeight="700">
            Main Supply / Demand Pool
          </text>
          <text x="36" y="60" fill="#B7BDC6" fontSize="10.5">
            Measures total Buy vs Sell dominance across the
          </text>
          <text x="36" y="76" fill="#B7BDC6" fontSize="10.5">
            completed Main Channel wave.
          </text>
          <rect x="36" y="96" width="296" height="10" rx="5" fill="#F6465D" />
          <rect x="36" y="96" width="118" height="10" rx="5" fill="#0ECB81" />
          <text x="36" y="123" fill="#0ECB81" fontSize="10" fontFamily="monospace">Buy Share</text>
          <text x="276" y="123" fill="#F6465D" fontSize="10" fontFamily="monospace">Sell Share</text>

          <rect x="372" y="18" width="328" height="122" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="388" y="40" fill="#EAECEF" fontSize="12" fontWeight="700">
            Forming Pool Health &amp; Count Live
          </text>
          <text x="388" y="60" fill="#B7BDC6" fontSize="10.5">
            Tracks whether new counter-candles are overtaking
          </text>
          <text x="388" y="76" fill="#B7BDC6" fontSize="10.5">
            the Main wave. Click Count Live as candles form.
          </text>
          <rect x="564" y="92" width="118" height="28" rx="6" fill="#252B34" stroke="#F0B90B" />
          <text x="623" y="110" textAnchor="middle" fill="#F0B90B" fontSize="11" fontWeight="700">
            Count Live
          </text>

          <rect x="20" y="156" width="680" height="124" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="38" y="180" fill="#F0B90B" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            HOW TO READ THE FORMING POOL PROGRESS BAR
          </text>
          <rect x="38" y="196" width="194" height="14" rx="3" fill="#F6465D" />
          <rect x="234" y="196" width="256" height="14" rx="3" fill="#F0B90B" />
          <rect x="492" y="196" width="190" height="14" rx="3" fill="#0ECB81" />
          <line x1="233" y1="190" x2="233" y2="218" stroke="#F7931A" strokeWidth="2" />
          <line x1="491" y1="190" x2="491" y2="218" stroke="#FFFFFF" strokeWidth="2" />

          <text x="135" y="236" textAnchor="middle" fill="#F6465D" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            0% – 30% · DRAINED
          </text>
          <text x="135" y="254" textAnchor="middle" fill="#B7BDC6" fontSize="9.5">
            Counter pressure weak
          </text>
          <text x="135" y="268" textAnchor="middle" fill="#B7BDC6" fontSize="9.5">
            Watch or Risky Counter Trade
          </text>

          <text x="362" y="236" textAnchor="middle" fill="#F0B90B" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            30% – 70% · BUILDING
          </text>
          <text x="362" y="254" textAnchor="middle" fill="#B7BDC6" fontSize="9.5">
            Pressure holding &amp; building
          </text>
          <text x="362" y="268" textAnchor="middle" fill="#B7BDC6" fontSize="9.5">
            Wait for 70% threshold
          </text>

          <text x="587" y="236" textAnchor="middle" fill="#0ECB81" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            70%+ · CONFIRMED
          </text>
          <text x="587" y="254" textAnchor="middle" fill="#B7BDC6" fontSize="9.5">
            Pool confirmation met
          </text>
          <text x="587" y="268" textAnchor="middle" fill="#B7BDC6" fontSize="9.5">
            Full LONG / SHORT alignment
          </text>
        </svg>
      )}

      {id === 'trap-vs-close' && (
        <svg viewBox="0 0 720 270" className="w-full h-auto rounded-lg block" role="img" aria-label="Trap Wick Sweep vs Confirmed Candle Close">
          <rect width="720" height="270" rx="10" fill="#0B0E11" />
          <rect x="20" y="18" width="330" height="234" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="38" y="42" fill="#BE123C" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            TRAP / WICK SWEEP (WAIT OR AVOID)
          </text>
          <line x1="38" y1="115" x2="332" y2="115" stroke="#D97706" strokeWidth="1.8" strokeDasharray="5 3" />
          <text x="275" y="108" fill="#B45309" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Trigger Level
          </text>
          <rect x="84" y="138" width="22" height="44" fill="#DC2626" />
          <rect x="128" y="128" width="22" height="32" fill="#059669" />
          <line x1="183" y1="68" x2="183" y2="164" stroke="#DC2626" strokeWidth="2.5" />
          <rect x="172" y="122" width="22" height="34" fill="#DC2626" />
          <text x="183" y="60" textAnchor="middle" fill="#BE123C" fontSize="10" fontFamily="monospace" fontWeight="700">
            XXX Wick
          </text>
          <rect x="216" y="136" width="22" height="42" fill="#DC2626" />
          <text x="38" y="218" fill="#0F172A" fontSize="11" fontWeight="700">
            Wick spikes past trigger, body closes inside
          </text>
          <text x="38" y="236" fill="#475569" fontSize="10">
            Awaiting Candle Close · Avoid chasing breakout traps
          </text>

          <rect x="370" y="18" width="330" height="234" rx="8" fill="#FFFFFF" stroke="#E2E8F0" />
          <text x="388" y="42" fill="#047857" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            TRIGGER CONFIRMED (VALID BREAK)
          </text>
          <line x1="388" y1="138" x2="682" y2="138" stroke="#D97706" strokeWidth="1.8" strokeDasharray="5 3" />
          <text x="625" y="131" fill="#B45309" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Trigger Level
          </text>
          <rect x="434" y="148" width="22" height="34" fill="#059669" />
          <rect x="478" y="122" width="22" height="26" fill="#059669" />
          <line x1="533" y1="74" x2="533" y2="128" stroke="#059669" strokeWidth="2.5" />
          <rect x="522" y="84" width="22" height="36" fill="#059669" />
          <rect x="566" y="66" width="22" height="28" fill="#059669" />
          <text x="533" y="66" textAnchor="middle" fill="#047857" fontSize="10" fontFamily="monospace" fontWeight="700">
            Body Close
          </text>
          <text x="388" y="218" fill="#0F172A" fontSize="11" fontWeight="700">
            Full candle closes beyond Entry + Pool confirms
          </text>
          <text x="388" y="236" fill="#475569" fontSize="10">
            Trigger Confirmed · Validated LONG or SHORT setup
          </text>
        </svg>
      )}

      {id === 'risky-counter-play' && (
        <svg viewBox="0 0 720 290" className="w-full h-auto rounded-lg block" role="img" aria-label="Executing Risky Counter-Trend Trades Inside the Forming Channel">
          <rect width="720" height="290" rx="10" fill="#FFFFFF" stroke="#CBD5E1" />
          <text x="28" y="34" fill="#0F172A" fontSize="12" fontWeight="700">
            Example: RISKY SHORT Inside a Main Bearish Structure
          </text>
          <line x1="28" y1="72" x2="565" y2="72" stroke="#DC2626" strokeWidth="1.6" strokeDasharray="5 3" />
          <rect x="572" y="62" width="124" height="20" rx="3" fill="#DC2626" />
          <text x="634" y="75.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Stop (Above Entry)
          </text>

          <line x1="28" y1="112" x2="565" y2="112" stroke="#D97706" strokeWidth="1.6" strokeDasharray="5 3" />
          <rect x="572" y="102" width="124" height="20" rx="3" fill="#D97706" />
          <text x="634" y="115.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Main Entry Level
          </text>

          <line x1="28" y1="142" x2="565" y2="142" stroke="#0F172A" strokeWidth="1.6" />
          <rect x="572" y="132" width="124" height="20" rx="3" fill="#0F172A" />
          <text x="634" y="145.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Form Short Entry
          </text>

          <line x1="28" y1="212" x2="565" y2="212" stroke="#B45309" strokeWidth="1.6" strokeDasharray="4 3" />
          <rect x="572" y="202" width="124" height="20" rx="3" fill="#B45309" />
          <text x="634" y="215.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace" fontWeight="700">
            Form Target (Exit)
          </text>

          <line x1="120" y1="176" x2="470" y2="118" stroke="#059669" strokeWidth="1.8" strokeDasharray="4 3" />
          <line x1="120" y1="226" x2="470" y2="168" stroke="#059669" strokeWidth="1.8" strokeDasharray="4 3" />
          <path d="M 385 142 L 485 204" stroke="#DC2626" strokeWidth="3" fill="none" />
          <polygon points="485,204 472,202 480,192" fill="#DC2626" />
          <text x="415" y="160" fill="#DC2626" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            RISKY SHORT
          </text>

          <rect x="28" y="242" width="668" height="32" rx="6" fill="#FEF3C7" stroke="#F59E0B" />
          <text x="44" y="262" fill="#92400E" fontSize="10.5" fontWeight="600">
            Rule: Reduced size · Exit at Form Target · Never hold if Forming Pool strengthens toward confirmation.
          </text>
        </svg>
      )}

      {id === 'calculator-risk' && (
        <svg viewBox="0 0 720 260" className="w-full h-auto rounded-lg block" role="img" aria-label="Position Calculator and Isolated Liquidation Guardrail">
          <rect width="720" height="260" rx="10" fill="#0B0E11" />
          <rect x="20" y="18" width="680" height="62" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="36" y="42" fill="#F0B90B" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            1. AUTO-FILLED INPUTS (STRATEGY RULES OR LIVE PRICE)
          </text>
          <text x="36" y="62" fill="#B7BDC6" fontSize="11">
            Direction (Long/Short), Entry, Target, and Stop-Loss fill automatically from the active signal.
          </text>

          <rect x="20" y="96" width="680" height="144" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="36" y="120" fill="#F0B90B" fontSize="10.5" fontFamily="monospace" fontWeight="700">
            2. SAFE ORDER OF LEVELS (LONG EXAMPLE — REVERSE FOR SHORT)
          </text>
          <line x1="56" y1="162" x2="664" y2="162" stroke="#2B3139" strokeWidth="4" strokeLinecap="round" />
          <circle cx="96" cy="162" r="7" fill="#F6465D" />
          <circle cx="246" cy="162" r="7" fill="#F7931A" />
          <circle cx="426" cy="162" r="7" fill="#EAECEF" />
          <circle cx="614" cy="162" r="7" fill="#0ECB81" />

          <text x="96" y="188" textAnchor="middle" fill="#F6465D" fontSize="10" fontFamily="monospace" fontWeight="700">
            LIQUIDATION
          </text>
          <text x="96" y="204" textAnchor="middle" fill="#848E9C" fontSize="9.5">
            Must sit far outside Stop
          </text>
          <text x="246" y="188" textAnchor="middle" fill="#F7931A" fontSize="10" fontFamily="monospace" fontWeight="700">
            STOP-LOSS
          </text>
          <text x="246" y="204" textAnchor="middle" fill="#848E9C" fontSize="9.5">
            Hits before Liquidation
          </text>
          <text x="426" y="188" textAnchor="middle" fill="#EAECEF" fontSize="10" fontFamily="monospace" fontWeight="700">
            ENTRY
          </text>
          <text x="426" y="204" textAnchor="middle" fill="#848E9C" fontSize="9.5">
            Strategy or Live Price
          </text>
          <text x="614" y="188" textAnchor="middle" fill="#0ECB81" fontSize="10" fontFamily="monospace" fontWeight="700">
            TARGET
          </text>
          <text x="614" y="204" textAnchor="middle" fill="#848E9C" fontSize="9.5">
            Check R:R &gt;= 1.5
          </text>

          <text x="36" y="226" fill="#FCD535" fontSize="10">
            Warning: If Leverage is too high and Liquidation sits inside your Stop-Loss, lower Leverage immediately.
          </text>
        </svg>
      )}

      {caption && (
        <figcaption className="text-[11px] text-[#848E9C] leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
