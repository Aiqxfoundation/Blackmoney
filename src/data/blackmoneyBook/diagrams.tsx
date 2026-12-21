import type { GuideDiagramId } from './types';

const FONT_SANS = 'Plus Jakarta Sans, system-ui, -apple-system, sans-serif';
const FONT_MONO = 'JetBrains Mono, ui-monospace, SFMono-Regular, monospace';

function renderSvgBody(id: GuideDiagramId) {
  switch (id) {
    case 'platform-architecture':
      return (
        <svg
          viewBox="0 0 800 240"
          className="w-full h-auto block"
          role="img"
          aria-label="How EthicX Analysis works: Live prices enter the private analysis core, producing a clear decision, key levels, and 15M opportunities for your risk plan"
        >
          <defs>
            <pattern id="bm-grid-arch" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
            <marker id="bm-ar-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#F0B90B" />
            </marker>
            <marker id="bm-ar-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#647080" />
            </marker>
          </defs>

          <rect width="800" height="240" rx="10" fill="#0B0E11" />
          <rect width="800" height="240" rx="10" fill="url(#bm-grid-arch)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            PLATFORM OVERVIEW
          </text>

          {/* Column 1: Live Prices */}
          <rect x="32" y="56" width="150" height="126" rx="10" fill="#12161E" stroke="#28303D" />
          <text x="48" y="82" fill="#848E9C" fontSize="10" fontWeight="600" letterSpacing="0.06em" fontFamily={FONT_MONO}>
            MARKET DATA
          </text>
          <text x="48" y="106" fill="#EAECEF" fontSize="14" fontWeight="700" fontFamily={FONT_SANS}>
            Live Prices
          </text>
          <line x1="48" y1="120" x2="166" y2="120" stroke="#222833" />
          <text x="48" y="140" fill="#B7BDC6" fontSize="11.5" fontFamily={FONT_SANS}>
            USDT crypto pairs
          </text>
          <text x="48" y="160" fill="#848E9C" fontSize="11" fontFamily={FONT_SANS}>
            1M to 1D candles
          </text>

          <line x1="182" y1="119" x2="220" y2="119" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-m)" />

          {/* Column 2: Analysis Core */}
          <rect x="226" y="48" width="186" height="142" rx="10" fill="#161C26" stroke="#F0B90B" strokeOpacity="0.6" strokeWidth="1.3" />
          <path d="M 226 58 Q 226 48 236 48 L 402 48 Q 412 48 412 58 L 412 78 L 226 78 Z" fill="#F0B90B" fillOpacity="0.12" />
          <text x="319" y="67" textAnchor="middle" fill="#F0B90B" fontSize="10" fontWeight="700" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            PRIVATE ENGINE
          </text>
          <text x="319" y="106" textAnchor="middle" fill="#EAECEF" fontSize="15" fontWeight="700" fontFamily={FONT_SANS}>
            Analysis Core
          </text>
          <text x="319" y="128" textAnchor="middle" fill="#B7BDC6" fontSize="11.5" fontFamily={FONT_SANS}>
            Reads trend &amp; structure
          </text>
          <rect x="250" y="144" width="138" height="30" rx="6" fill="#0B0E11" stroke="#2B3340" strokeDasharray="3 3" />
          <text x="319" y="163" textAnchor="middle" fill="#848E9C" fontSize="10" fontWeight="600" fontFamily={FONT_MONO}>
            Strategy kept private
          </text>

          {/* Branch Connectors */}
          <path d="M 412 96 L 440 96 L 440 76 L 462 76" fill="none" stroke="#F0B90B" strokeWidth="1.6" markerEnd="url(#bm-ar-g)" />
          <path d="M 412 119 L 462 119" fill="none" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-m)" />
          <path d="M 412 142 L 440 142 L 440 162 L 462 162" fill="none" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-m)" />

          {/* Column 3: Clear Outputs */}
          <rect x="468" y="56" width="150" height="38" rx="8" fill="#12161E" stroke="#0ECB81" strokeOpacity="0.5" />
          <text x="484" y="79" fill="#0ECB81" fontSize="12" fontWeight="600" fontFamily={FONT_SANS}>
            Clear Decision
          </text>

          <rect x="468" y="100" width="150" height="38" rx="8" fill="#12161E" stroke="#28303D" />
          <text x="484" y="123" fill="#EAECEF" fontSize="12" fontWeight="600" fontFamily={FONT_SANS}>
            Key Price Levels
          </text>

          <rect x="468" y="144" width="150" height="38" rx="8" fill="#12161E" stroke="#38BDF8" strokeOpacity="0.5" />
          <text x="484" y="167" fill="#38BDF8" fontSize="12" fontWeight="600" fontFamily={FONT_SANS}>
            15M Opportunities
          </text>

          <line x1="618" y1="119" x2="652" y2="119" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-m)" />

          {/* Column 4: You Decide */}
          <rect x="658" y="56" width="110" height="126" rx="10" fill="#12161E" stroke="#28303D" />
          <text x="713" y="88" textAnchor="middle" fill="#848E9C" fontSize="10" fontWeight="600" letterSpacing="0.06em" fontFamily={FONT_MONO}>
            YOU
          </text>
          <text x="713" y="114" textAnchor="middle" fill="#EAECEF" fontSize="14" fontWeight="700" fontFamily={FONT_SANS}>
            Risk &amp;
          </text>
          <text x="713" y="133" textAnchor="middle" fill="#EAECEF" fontSize="14" fontWeight="700" fontFamily={FONT_SANS}>
            Order
          </text>
          <text x="713" y="158" textAnchor="middle" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            Full control
          </text>

          <line x1="32" y1="205" x2="768" y2="205" stroke="#1E242E" />
          <text x="32" y="224" fill="#848E9C" fontSize="11" fontFamily={FONT_SANS}>
            The platform organizes the data and signals. Your trade size, leverage, and order execution always stay with you.
          </text>
        </svg>
      );

    case 'daily-lock-cycle':
      return (
        <svg
          viewBox="0 0 800 226"
          className="w-full h-auto block"
          role="img"
          aria-label="Daily UTC cycle: Pick a coin and timeframe, click Analyze once, setup stays locked all day with no re-analyze, then resets automatically at 00:00 UTC so you can analyze fresh"
        >
          <defs>
            <pattern id="bm-grid-cycle" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
            <marker id="bm-ar-cy" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#F0B90B" />
            </marker>
            <marker id="bm-ar-cy-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#38BDF8" />
            </marker>
          </defs>

          <rect width="800" height="226" rx="10" fill="#0B0E11" />
          <rect width="800" height="226" rx="10" fill="url(#bm-grid-cycle)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            DAILY UTC CYCLE · ONE ANALYSIS PER PAIR EACH DAY
          </text>

          {[
            { x: 32, step: '01', title: 'Select Coin', line1: 'Open Markets and', line2: 'pick a timeframe', color: '#EAECEF', stroke: '#28303D', op: 1 },
            { x: 222, step: '02', title: 'Analyze Once', line1: 'Saves decision &', line2: 'levels into History', color: '#F0B90B', stroke: '#F0B90B', op: 0.6 },
            { x: 412, step: '03', title: 'Locked All Day', line1: 'No re-analyze until', line2: 'the UTC day ends', color: '#F7931A', stroke: '#F7931A', op: 0.55 },
            { x: 602, step: '04', title: '00:00 UTC Reset', line1: 'History clears so', line2: 'you analyze fresh', color: '#38BDF8', stroke: '#38BDF8', op: 0.6 },
          ].map((box, i) => (
            <g key={box.step}>
              <rect x={box.x} y="54" width="166" height="100" rx="10" fill="#12161E" stroke={box.stroke} strokeOpacity={box.op} />
              <text x={box.x + 16} y="78" fill={box.color} fontSize="10.5" fontWeight="700" fontFamily={FONT_MONO}>
                {box.step}
              </text>
              <text x={box.x + 16} y="102" fill="#EAECEF" fontSize="14" fontWeight="700" fontFamily={FONT_SANS}>
                {box.title}
              </text>
              <text x={box.x + 16} y="123" fill="#9EA7B4" fontSize="11" fontFamily={FONT_SANS}>
                {box.line1}
              </text>
              <text x={box.x + 16} y="139" fill="#9EA7B4" fontSize="11" fontFamily={FONT_SANS}>
                {box.line2}
              </text>
              {i < 3 && (
                <line x1={box.x + 166} y1="104" x2={box.x + 184} y2="104" stroke="#F0B90B" strokeOpacity="0.7" strokeWidth="1.6" markerEnd="url(#bm-ar-cy)" />
              )}
            </g>
          ))}

          {/* Return Reset Loop Arrow */}
          <path
            d="M 685 154 L 685 186 Q 685 194 677 194 L 123 194 Q 115 194 115 186 L 115 162"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity="0.5"
            strokeWidth="1.4"
            strokeDasharray="5 4"
            markerEnd="url(#bm-ar-cy-b)"
          />
          <rect x="296" y="182" width="208" height="24" rx="6" fill="#0B0E11" stroke="#1E2B38" />
          <text x="400" y="198" textAnchor="middle" fill="#38BDF8" fontSize="10.5" fontWeight="600" fontFamily={FONT_MONO}>
            New UTC day begins · ready again
          </text>
        </svg>
      );

    case 'mtf-alignment':
      return (
        <svg
          viewBox="0 0 800 226"
          className="w-full h-auto block"
          role="img"
          aria-label="Top-down timeframe reading order: 1D and 4H for main trend, 1H for current structure, 15M, 5M, and 1M for entry timing"
        >
          <defs>
            <pattern id="bm-grid-mtf" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
            <marker id="bm-ar-dn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#F0B90B" />
            </marker>
          </defs>

          <rect width="800" height="226" rx="10" fill="#0B0E11" />
          <rect width="800" height="226" rx="10" fill="url(#bm-grid-mtf)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            TOP-DOWN TIMEFRAME GUIDE
          </text>

          {/* Vertical Direction Arrow on left */}
          <line x1="48" y1="68" x2="48" y2="188" stroke="#F0B90B" strokeOpacity="0.6" strokeWidth="1.6" markerEnd="url(#bm-ar-dn)" />

          {/* Tier 1 */}
          <rect x="72" y="54" width="696" height="44" rx="8" fill="#12161E" stroke="#F0B90B" strokeOpacity="0.55" />
          <text x="92" y="81" fill="#F0B90B" fontSize="11.5" fontWeight="700" fontFamily={FONT_MONO}>
            1D · 4H
          </text>
          <line x1="168" y1="65" x2="168" y2="87" stroke="#252C38" />
          <text x="188" y="81" fill="#EAECEF" fontSize="13.5" fontWeight="700" fontFamily={FONT_SANS}>
            Big Picture Trend
          </text>
          <text x="366" y="81" fill="#9EA7B4" fontSize="12" fontFamily={FONT_SANS}>
            Shows the main direction and major price zones.
          </text>

          {/* Tier 2 */}
          <rect x="116" y="110" width="608" height="44" rx="8" fill="#12161E" stroke="#38BDF8" strokeOpacity="0.5" />
          <text x="136" y="137" fill="#38BDF8" fontSize="11.5" fontWeight="700" fontFamily={FONT_MONO}>
            1H
          </text>
          <line x1="184" y1="121" x2="184" y2="143" stroke="#252C38" />
          <text x="204" y="137" fill="#EAECEF" fontSize="13.5" fontWeight="700" fontFamily={FONT_SANS}>
            Market Structure
          </text>
          <text x="366" y="137" fill="#9EA7B4" fontSize="12" fontFamily={FONT_SANS}>
            Shows if the move is steady, slowing, or shifting.
          </text>

          {/* Tier 3 */}
          <rect x="160" y="166" width="520" height="42" rx="8" fill="#12161E" stroke="#0ECB81" strokeOpacity="0.55" />
          <text x="180" y="191" fill="#0ECB81" fontSize="11" fontWeight="700" fontFamily={FONT_MONO}>
            15M · 5M · 1M
          </text>
          <line x1="292" y1="177" x2="292" y2="197" stroke="#252C38" />
          <text x="312" y="191" fill="#EAECEF" fontSize="13.5" fontWeight="700" fontFamily={FONT_SANS}>
            Entry Timing
          </text>
          <text x="444" y="191" fill="#9EA7B4" fontSize="12" fontFamily={FONT_SANS}>
            Helps fine-tune entry and stop placement.
          </text>
        </svg>
      );

    case 'signal-lifecycle':
      return (
        <svg
          viewBox="0 0 800 228"
          className="w-full h-auto block"
          role="img"
          aria-label="How trading decisions move from Neutral to Watch, then either Confirmed Long or Short or Avoid and Missed, and finally Target or Invalidated"
        >
          <defs>
            <pattern id="bm-grid-sig" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
            <marker id="bm-s-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#647080" />
            </marker>
            <marker id="bm-s-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#0ECB81" />
            </marker>
            <marker id="bm-s-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#F6465D" />
            </marker>
          </defs>

          <rect width="800" height="228" rx="10" fill="#0B0E11" />
          <rect width="800" height="228" rx="10" fill="url(#bm-grid-sig)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            HOW DECISIONS PROGRESS
          </text>

          {/* Neutral */}
          <rect x="32" y="78" width="136" height="66" rx="10" fill="#12161E" stroke="#28303D" />
          <text x="100" y="106" textAnchor="middle" fill="#EAECEF" fontSize="13" fontWeight="700" fontFamily={FONT_SANS}>
            NEUTRAL
          </text>
          <text x="100" y="125" textAnchor="middle" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            No clear setup
          </text>

          <line x1="168" y1="111" x2="206" y2="111" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-s-m)" />

          {/* Watch */}
          <rect x="212" y="78" width="142" height="66" rx="10" fill="#12161E" stroke="#F0B90B" strokeOpacity="0.6" />
          <text x="283" y="106" textAnchor="middle" fill="#F0B90B" fontSize="13" fontWeight="700" fontFamily={FONT_SANS}>
            WATCH
          </text>
          <text x="283" y="125" textAnchor="middle" fill="#9EA7B4" fontSize="10.5" fontFamily={FONT_SANS}>
            Wait for confirm
          </text>

          {/* Branch lines */}
          <path d="M 354 98 L 382 98 L 382 78 L 408 78" fill="none" stroke="#0ECB81" strokeWidth="1.6" markerEnd="url(#bm-s-g)" />
          <path d="M 354 124 L 382 124 L 382 150 L 408 150" fill="none" stroke="#F6465D" strokeWidth="1.6" markerEnd="url(#bm-s-r)" />

          {/* Confirmed */}
          <rect x="414" y="48" width="166" height="58" rx="10" fill="#12161E" stroke="#0ECB81" strokeOpacity="0.65" />
          <text x="497" y="74" textAnchor="middle" fill="#0ECB81" fontSize="13" fontWeight="700" fontFamily={FONT_SANS}>
            LONG / SHORT
          </text>
          <text x="497" y="92" textAnchor="middle" fill="#B7BDC6" fontSize="10.5" fontFamily={FONT_SANS}>
            Confirmed direction
          </text>

          {/* Avoid / Missed */}
          <rect x="414" y="122" width="166" height="58" rx="10" fill="#12161E" stroke="#F6465D" strokeOpacity="0.5" />
          <text x="497" y="148" textAnchor="middle" fill="#F6465D" fontSize="13" fontWeight="700" fontFamily={FONT_SANS}>
            AVOID / MISSED
          </text>
          <text x="497" y="166" textAnchor="middle" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            Do not force entry
          </text>

          <line x1="580" y1="77" x2="614" y2="77" stroke="#0ECB81" strokeWidth="1.6" markerEnd="url(#bm-s-g)" />

          {/* Outcome */}
          <rect x="620" y="48" width="148" height="58" rx="10" fill="#12161E" stroke="#38BDF8" strokeOpacity="0.55" />
          <text x="694" y="74" textAnchor="middle" fill="#38BDF8" fontSize="12.5" fontWeight="700" fontFamily={FONT_SANS}>
            TARGET HIT
          </text>
          <text x="694" y="92" textAnchor="middle" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            or Invalidated
          </text>

          {/* Risky Callout */}
          <rect x="620" y="122" width="148" height="58" rx="10" fill="#12161E" stroke="#F7931A" strokeOpacity="0.45" strokeDasharray="4 3" />
          <text x="694" y="148" textAnchor="middle" fill="#F7931A" fontSize="12.5" fontWeight="700" fontFamily={FONT_SANS}>
            RISKY SETUP
          </text>
          <text x="694" y="166" textAnchor="middle" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            Use smaller size
          </text>

          <text x="32" y="208" fill="#848E9C" fontSize="11" fontFamily={FONT_SANS}>
            Standing aside during Neutral, Watch, Avoid, or Missed protects your account balance.
          </text>
        </svg>
      );

    case 'risk-geometry':
      return (
        <svg
          viewBox="0 0 800 220"
          className="w-full h-auto block"
          role="img"
          aria-label="Safe long trade order: Liquidation sits past Stop-Loss, followed by Entry and Target"
        >
          <defs>
            <pattern id="bm-grid-risk" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
          </defs>

          <rect width="800" height="220" rx="10" fill="#0B0E11" />
          <rect width="800" height="220" rx="10" fill="url(#bm-grid-risk)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            SAFE PRICE ORDER · LONG EXAMPLE (REVERSE FOR SHORT)
          </text>

          {/* Shaded Range Bars */}
          <rect x="64" y="58" width="176" height="48" rx="4" fill="#F6465D" fillOpacity="0.1" />
          <rect x="240" y="58" width="160" height="48" fill="#F7931A" fillOpacity="0.12" />
          <rect x="400" y="58" width="336" height="48" rx="4" fill="#0ECB81" fillOpacity="0.12" />

          <text x="152" y="86" textAnchor="middle" fill="#FF8A9B" fontSize="10.5" fontWeight="600" fontFamily={FONT_MONO}>
            SAFETY GAP
          </text>
          <text x="320" y="86" textAnchor="middle" fill="#F7931A" fontSize="10.5" fontWeight="600" fontFamily={FONT_MONO}>
            MAX LOSS (1R)
          </text>
          <text x="568" y="86" textAnchor="middle" fill="#0ECB81" fontSize="10.5" fontWeight="600" fontFamily={FONT_MONO}>
            TARGET GAIN (R:R)
          </text>

          <line x1="64" y1="122" x2="736" y2="122" stroke="#2C3442" strokeWidth="3.5" strokeLinecap="round" />

          {[
            { x: 64, color: '#F6465D', label: 'Liquidation', sub: 'Forced close', align: 'start' as const },
            { x: 240, color: '#F7931A', label: 'Stop-Loss', sub: 'Planned exit', align: 'middle' as const },
            { x: 400, color: '#EAECEF', label: 'Entry', sub: 'Trade open', align: 'middle' as const },
            { x: 736, color: '#0ECB81', label: 'Target', sub: 'Take profit', align: 'end' as const },
          ].map((pt) => (
            <g key={pt.label}>
              <line x1={pt.x} y1="58" x2={pt.x} y2="122" stroke={pt.color} strokeOpacity="0.6" strokeDasharray="3 3" />
              <circle cx={pt.x} cy="122" r="7" fill="#0B0E11" stroke={pt.color} strokeWidth="2.5" />
              <text x={pt.x} y="150" textAnchor={pt.align} fill={pt.color} fontSize="13" fontWeight="700" fontFamily={FONT_SANS}>
                {pt.label}
              </text>
              <text x={pt.x} y="168" textAnchor={pt.align} fill="#848E9C" fontSize="11" fontFamily={FONT_SANS}>
                {pt.sub}
              </text>
            </g>
          ))}

          <line x1="32" y1="188" x2="768" y2="188" stroke="#1E242E" />
          <text x="32" y="206" fill="#848E9C" fontSize="11" fontFamily={FONT_SANS}>
            Always lower leverage if Liquidation moves too close to your Stop-Loss.
          </text>
        </svg>
      );

    case 'vault-blueprint':
      return (
        <svg
          viewBox="0 0 800 198"
          className="w-full h-auto block"
          role="img"
          aria-label="Account verification unlocks referral rewards: +2 Credits and +1 Gem per verified invite, and +5 Diamonds per Advance invite"
        >
          <defs>
            <pattern id="bm-grid-vault" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
            <marker id="bm-ar-v" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 1 1.5 L 8 5 L 1 8.5 z" fill="#647080" />
            </marker>
          </defs>

          <rect width="800" height="198" rx="10" fill="#0B0E11" />
          <rect width="800" height="198" rx="10" fill="url(#bm-grid-vault)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            VERIFICATION &amp; REWARD STRUCTURE
          </text>

          {/* Left Gate */}
          <rect x="32" y="58" width="196" height="106" rx="10" fill="#12161E" stroke="#F0B90B" strokeOpacity="0.6" />
          <text x="50" y="86" fill="#F0B90B" fontSize="10" fontWeight="700" fontFamily={FONT_MONO}>
            ONE-TIME CHECK
          </text>
          <text x="50" y="112" fill="#EAECEF" fontSize="14.5" fontWeight="700" fontFamily={FONT_SANS}>
            WhatsApp Verified
          </text>
          <text x="50" y="134" fill="#9EA7B4" fontSize="11" fontFamily={FONT_SANS}>
            One real person per account
          </text>

          <path d="M 228 92 L 278 82" fill="none" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-v)" />
          <path d="M 228 128 L 278 138" fill="none" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-v)" />

          {/* Credits */}
          <rect x="284" y="54" width="222" height="52" rx="9" fill="#12161E" stroke="#F0B90B" strokeOpacity="0.45" />
          <text x="302" y="77" fill="#F0B90B" fontSize="14" fontWeight="700" fontFamily={FONT_MONO}>
            +2
          </text>
          <text x="332" y="77" fill="#EAECEF" fontSize="13.5" fontWeight="700" fontFamily={FONT_SANS}>
            Credits
          </text>
          <text x="302" y="95" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            Used for daily chart analyses
          </text>

          {/* Gems */}
          <rect x="284" y="116" width="222" height="52" rx="9" fill="#12161E" stroke="#0ECB81" strokeOpacity="0.5" />
          <text x="302" y="139" fill="#0ECB81" fontSize="14" fontWeight="700" fontFamily={FONT_MONO}>
            +1
          </text>
          <text x="332" y="139" fill="#EAECEF" fontSize="13.5" fontWeight="700" fontFamily={FONT_SANS}>
            Gem
          </text>
          <text x="302" y="157" fill="#848E9C" fontSize="10.5" fontFamily={FONT_SANS}>
            Saved in your Rewards Vault
          </text>

          <line x1="506" y1="112" x2="544" y2="112" stroke="#647080" strokeWidth="1.6" markerEnd="url(#bm-ar-v)" />

          {/* Diamonds */}
          <rect x="550" y="58" width="218" height="106" rx="10" fill="#12161E" stroke="#38BDF8" strokeOpacity="0.6" />
          <text x="568" y="86" fill="#38BDF8" fontSize="10" fontWeight="700" fontFamily={FONT_MONO}>
            ADVANCE REFERRAL
          </text>
          <text x="568" y="119" fill="#38BDF8" fontSize="22" fontWeight="700" fontFamily={FONT_MONO}>
            +5
          </text>
          <text x="610" y="119" fill="#EAECEF" fontSize="15" fontWeight="700" fontFamily={FONT_SANS}>
            Diamonds
          </text>
          <text x="568" y="142" fill="#9EA7B4" fontSize="11" fontFamily={FONT_SANS}>
            Saved for future airdrop rewards
          </text>
        </svg>
      );

    case 'tier-architecture':
      return (
        <svg
          viewBox="0 0 800 206"
          className="w-full h-auto block"
          role="img"
          aria-label="Three account tiers from basic Unverified to Verified full tools and Advance with unlimited analyses, overlays, and 15M opportunities"
        >
          <defs>
            <pattern id="bm-grid-tier" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#181D26" strokeWidth="1" />
            </pattern>
          </defs>

          <rect width="800" height="206" rx="10" fill="#0B0E11" />
          <rect width="800" height="206" rx="10" fill="url(#bm-grid-tier)" />

          <text x="32" y="34" fill="#848E9C" fontSize="10.5" fontWeight="600" letterSpacing="0.08em" fontFamily={FONT_MONO}>
            ACCOUNT ACCESS LEVELS
          </text>

          {/* Baseline */}
          <line x1="32" y1="176" x2="768" y2="176" stroke="#252C38" strokeWidth="1.5" />

          {/* Unverified */}
          <rect x="32" y="116" width="228" height="60" rx="9" fill="#12161E" stroke="#28303D" />
          <text x="50" y="143" fill="#B7BDC6" fontSize="14.5" fontWeight="700" fontFamily={FONT_SANS}>
            Unverified
          </text>
          <text x="50" y="162" fill="#6E7785" fontSize="11.5" fontFamily={FONT_SANS}>
            Basic market summary only
          </text>

          {/* Verified */}
          <rect x="286" y="84" width="228" height="92" rx="9" fill="#12161E" stroke="#0ECB81" strokeOpacity="0.55" />
          <text x="304" y="109" fill="#0ECB81" fontSize="10" fontWeight="700" fontFamily={FONT_MONO}>
            VERIFIED ACCOUNT
          </text>
          <text x="304" y="133" fill="#EAECEF" fontSize="15" fontWeight="700" fontFamily={FONT_SANS}>
            Verified
          </text>
          <text x="304" y="154" fill="#9EA7B4" fontSize="11.5" fontFamily={FONT_SANS}>
            Full tools · 1 credit per analysis
          </text>

          {/* Advance */}
          <rect x="540" y="50" width="228" height="126" rx="9" fill="#161C26" stroke="#F0B90B" strokeOpacity="0.7" strokeWidth="1.3" />
          <text x="558" y="76" fill="#F0B90B" fontSize="10" fontWeight="700" fontFamily={FONT_MONO}>
            FULL ACCESS
          </text>
          <text x="558" y="103" fill="#EAECEF" fontSize="16" fontWeight="700" fontFamily={FONT_SANS}>
            Advance
          </text>
          <text x="558" y="128" fill="#C7CDD6" fontSize="11.5" fontFamily={FONT_SANS}>
            Unlimited daily analyses
          </text>
          <text x="558" y="148" fill="#C7CDD6" fontSize="11.5" fontFamily={FONT_SANS}>
            Chart overlays &amp; 15M setups
          </text>
        </svg>
      );
  }
}

export function GuideDiagram({ id, caption }: { id: GuideDiagramId; caption?: string }) {
  return (
    <figure className="my-6 rounded-xl border border-[#232830] bg-[#0B0E11] overflow-hidden">
      <div className="p-1.5 sm:p-2">{renderSvgBody(id)}</div>
      {caption && (
        <figcaption className="px-4 py-2.5 border-t border-[#1E232B] bg-[#0F131A] text-xs text-[#848E9C] leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
