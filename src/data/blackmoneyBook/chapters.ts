import type { GuideChapter } from './types';

export const BLACKMONEY_GUIDE_CHAPTERS: GuideChapter[] = [
  {
    number: '01',
    partLabel: 'Platform',
    kicker: '',
    title: 'Workspace & Main Features',
    lead: 'BLACKMONEY brings live market selection, chart range analysis, trade decisions, opportunity scanning, and risk sizing into one clean workspace.',
    diagramId: 'platform-map',
    diagramCaption:
      'Workspace layout: Markets menu, Chart desk, Structure strip, Decision & Pool desk, and Position Calculator.',
    blocks: [
      {
        type: 'prose',
        heading: 'Getting Started in Four Steps',
        paragraphs: [
          'Open the **Markets** menu from the top-left icon to search any USDT pair, pin favorites, or switch recent coins. Choose your timeframe above the chart: `1D`, `4H`, and `1H` for higher-timeframe direction, or `15M`, `5M`, and `1M` for lower-timeframe timing.',
          'Click **Analyze** once to lock the active range and view the full structure. Panning or zooming afterward never alters your locked setup until you click **Re-Analyze**.',
        ],
      },
      {
        type: 'table',
        title: 'Main Platform Features',
        headers: ['Feature', 'Purpose'],
        rows: [
          ['**Chart & Desk**', 'Live chart with active Range Areas, key levels, Decision Verdict, Pool Health, and Calculator.'],
          ['**Analyze / Re-Analyze**', 'Locks the current market structure for active tracking; refreshes levels only when clicked again.'],
          ['**Overlays & Fit Channel**', 'Toggle chart layers cleanly, expand with **View Full**, or click **Fit Channel** to reset the view.'],
          ['**Recent Opportunities**', 'Scans 15M markets for pairs with active setups or building momentum—click any row to load it.'],
          ['**Saved History**', 'Tracks your analyzed pairs with live status (`TRACKING`, `WAITING REVERSAL`, `TARGET REACHED`).'],
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '02',
    partLabel: 'Chart & Ranges',
    kicker: '',
    title: 'Chart Range Areas & Key Price Levels',
    lead: 'The chart maps market boundaries into clear range corridors and decision zones so you always know where price is trading relative to key support and resistance.',
    diagramId: 'chart-structure',
    diagramCaption:
      'Chart view showing the primary trend corridor, active counter-range area, Entry Zone, Stop, Target, and high-activity volume bars.',
    blocks: [
      {
        type: 'twoCol',
        left: {
          title: 'Range Areas on Chart',
          tone: 'gold',
          points: [
            '**Primary Range**: Solid channel rails framing the dominant trend from outer High to outer Low.',
            '**Active Counter-Range**: Dashed inner channel showing live opposing pressure inside or against the primary range.',
            '**Support & Resistance Bands**: Dynamic upper and lower boundaries where reversals or breakouts happen.',
          ],
        },
        right: {
          title: 'Key Price Tags',
          tone: 'green',
          points: [
            '**Entry / Trigger**: Key decision threshold separating bullish and bearish control.',
            '**Form Tgt / Range Band**: Near-term boundary target during counter-range moves.',
            '**Target & Stop**: Planned profit objective and invalidation exit level.',
          ],
        },
      },
      {
        type: 'rules',
        title: 'Reading the Structure Bar',
        tone: 'neutral',
        items: [
          {
            label: 'Candle State',
            detail: '**Live Candle** means the bar is still moving—wait for close on breakouts. **Closed Candle** confirms the bar finished.',
          },
          {
            label: 'Timeframe Alignment',
            detail: 'Shows whether higher timeframes (`1D–1H`) and lower timeframes (`15M–1M`) agree or diverge.',
          },
          {
            label: 'Price Position',
            detail: 'Plain-language readout of where price sits inside the active Range Area right now.',
          },
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '03',
    partLabel: 'Market Behavior',
    kicker: '',
    title: 'Market Behavior, Volume & Pool Health',
    lead: 'Price movement is only reliable when supported by real market participation. BLACKMONEY reads both price range behavior and live order-flow strength.',
    diagramId: 'volume-pool-guide',
    diagramCaption:
      'Market strength comparison and Pool Health status bar updated live with Count Live.',
    blocks: [
      {
        type: 'prose',
        heading: 'How Market Behavior Plays Out',
        paragraphs: [
          'Markets alternate between **directional expansion** (clean trend moves following strong volume) and **range consolidation** (sideways movement between upper resistance and lower support). When price reaches a major Range Band without breakout volume, rejection or reversal often begins from that zone.',
          '**Gold Vol** bars highlight standout volume spikes near major highs, lows, or turning points—signaling strong market activity behind a move.',
        ],
      },
      {
        type: 'table',
        title: 'Pool Health Status Guide',
        headers: ['Pool Status', 'Market Behavior', 'Trader Guidance'],
        rows: [
          ['**Weak / Drained**', 'Opposing pressure has not built meaningful strength.', 'Favors prevailing trend control or brief counter-range moves toward the nearby band.'],
          ['**Building**', 'Buyers or sellers are actively accumulating, but control is not locked.', 'Stay patient. Click **Count Live** as candles close to monitor progress.'],
          ['**Confirmed**', 'Strong opposing volume backs the directional shift.', 'Supports high-conviction **LONG** or **SHORT** verdicts when candle close aligns.'],
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '04',
    partLabel: 'Decisions',
    kicker: '',
    title: 'Watch Decisions: Wait & Prepare',
    lead: 'When the Decision Desk shows any WATCH state, it is an explicit instruction to WAIT—not an entry signal.',
    blocks: [
      {
        type: 'callout',
        title: 'Core Rule: Watch Means Wait',
        tone: 'amber',
        body: 'Do not jump into a trade while a **WATCH** verdict is displayed. Market confirmation is still incomplete. Prepare your plan in the Calculator and wait for a confirmed close.',
      },
      {
        type: 'table',
        title: 'Watch Verdicts Explained',
        headers: ['Decision', 'What the Market Is Doing', 'Required Action'],
        rows: [
          [
            '**WATCH LONG**',
            'Price is approaching or testing a bullish decision zone without full candle and volume confirmation.',
            '**Wait.** Enter only if the verdict upgrades to **LONG** with Trigger Confirmed.',
          ],
          [
            '**WATCH SHORT**',
            'Price is testing a bearish trigger or resistance zone, awaiting confirmation.',
            '**Wait.** Do not sell early into support; wait for a confirmed close and **SHORT** verdict.',
          ],
          [
            '**WATCH REVERSAL**',
            'Price reached a major Range Boundary where a reversal can begin (`Waiting Reversal`).',
            '**Wait.** Stop chasing the prior move; book counter profits and watch for a confirmed bounce or volume breakout.',
          ],
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '05',
    partLabel: 'Decisions',
    kicker: '',
    title: 'Actionable Decisions: LONG, SHORT & RISKY',
    lead: 'Enter trades only when BLACKMONEY issues an active directional verdict—and match your position size to whether the setup is Confirmed or Risky.',
    diagramId: 'risky-counter-play',
    diagramCaption:
      'Counter-range RISKY setups trade short distances inside the active range with reduced size and strict exit at the Range Target.',
    blocks: [
      {
        type: 'twoCol',
        left: {
          title: 'Confirmed LONG & SHORT',
          tone: 'green',
          points: [
            '**When Shown**: Structure, confirmed candle close, and volume strength align.',
            '**LONG**: Enter near the Entry level with Stop below support, targeting the displayed Target.',
            '**SHORT**: Enter near the Entry level with Stop above resistance, targeting the displayed Target.',
            '**Management**: Let winners work toward Target; never move your Stop further away.',
          ],
        },
        right: {
          title: 'RISKY LONG & RISKY SHORT',
          tone: 'red',
          points: [
            '**When Shown**: Short-term counter-trend opportunity inside an active Range Area.',
            '**Position Size**: Always reduce margin and leverage compared to confirmed setups.',
            '**Fixed Exit**: Take profits at the nearby **Range Target** (`Form Low` / `Form High`).',
            '**Strict Exit**: Exit immediately if Stop hits or opposing strength builds rapidly.',
          ],
        },
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '06',
    partLabel: 'Decisions & Signals',
    kicker: '',
    title: 'Protection Verdicts & Important Chart Signals',
    lead: 'Protecting capital from traps, chop, and late entries is just as important as catching winning moves.',
    diagramId: 'trap-vs-close',
    diagramCaption:
      'False wick sweeps snap back inside the level; only a full candle close confirms a valid breakout.',
    blocks: [
      {
        type: 'table',
        title: 'Stand-Aside & Protection Verdicts',
        headers: ['Decision', 'Market Condition', 'What to Do'],
        rows: [
          ['**AVOID LONG / SHORT**', 'Opposing side holds control or risk of a false move is high.', 'Stand aside. Never force an order against an Avoid warning.'],
          ['**CONSOLIDATE**', 'Price is chopping sideways inside a balanced Range Area.', 'Stay flat until a candle closes cleanly outside the range.'],
          ['**MISSED ENTRY**', 'Most of the move toward Target has already played out.', 'Do not chase extended candles—wait for a retest or scan **Recent Opportunities**.'],
          ['**NEUTRAL / INVALIDATED**', 'No directional edge remains or the invalidation level broke.', 'Stay flat and click **Re-Analyze** to inspect the updated structure.'],
        ],
      },
      {
        type: 'rules',
        title: 'Important Chart Signals',
        tone: 'gold',
        items: [
          {
            label: 'Trigger Confirmed vs Awaiting Candle Close',
            detail: '**Trigger Confirmed** means a candle closed beyond the trigger; **Awaiting Candle Close** warns that price is still unconfirmed.',
          },
          {
            label: 'Trap Sweep / Wick Sweep',
            detail: 'Sharp wick poked past support or resistance and snapped back inside—avoid chasing fake breakouts.',
          },
          {
            label: 'Breakout / Target Hit',
            detail: '**Breakout** confirms a sustained close outside a boundary; **Target Hit** signals profit objective reached—secure gains and **Re-Analyze**.',
          },
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '07',
    partLabel: 'Execution & Risk',
    kicker: '',
    title: 'Position Calculator & Pre-Trade Checklist',
    lead: 'Check your exact dollar risk, Reward-to-Risk ratio, and Isolated Liquidation safety before placing any order.',
    diagramId: 'calculator-risk',
    diagramCaption:
      'Safe order of levels: Isolated Liquidation must always sit safely beyond your Stop-Loss.',
    blocks: [
      {
        type: 'rules',
        title: 'Using the Position Calculator',
        tone: 'gold',
        items: [
          {
            label: 'Strategy Rules vs Live Price',
            detail: 'Levels auto-fill from the active setup. Toggle between **Strategy Rules** and **Live Price** anytime, or click **Reset**.',
          },
          {
            label: 'Margin & Leverage',
            detail: 'Set your Margin (USDT) and Leverage (`1x–50x`) to preview total Position Size, **Est. Profit**, **Max Loss**, and **R:R**.',
          },
          {
            label: 'Liquidation Guardrail',
            detail: 'Verify **Isolated Liquidation** sits well outside your **Stop-Loss**. If it is too close, lower your leverage before entering.',
          },
        ],
      },
      {
        type: 'checklist',
        title: '5-Point Pre-Trade Check',
        items: [
          'Selected market and timeframe, clicked **Analyze**, and checked the full Range Area.',
          'Verified **Decision Verdict** is actionable (`LONG`, `SHORT`, or reduced-size `RISKY`)—not `WATCH`, `AVOID`, or `MISSED ENTRY`.',
          'Confirmed **Trigger Confirmed** and supportive **Pool Health** with **Count Live**.',
          'Checked **Trap / Wick Sweep** warnings to ensure you are not chasing a spike.',
          'Confirmed Stop-Loss, R:R ratio, and safe Liquidation distance in the Calculator.',
        ],
      },
    ],
    keyTakeaway: '',
  },
];
