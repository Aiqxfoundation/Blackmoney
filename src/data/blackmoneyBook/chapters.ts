import type { GuideChapter } from './types';

export const BLACKMONEY_GUIDE_CHAPTERS: GuideChapter[] = [
  {
    number: '01',
    partLabel: 'Platform Basics',
    kicker: 'Chapter 01 · Getting Started',
    title: 'Platform Layout & Daily Workflow',
    lead: 'BLACKMONEY organizes live market structure, chart overlays, pool health, trade decisions, and position sizing into one focused workspace.',
    diagramId: 'platform-map',
    diagramCaption:
      'Complete applied workspace: Top navigation, live white chart desk, Structure bar, Decision & Pool desk, and Position Calculator.',
    blocks: [
      {
        type: 'prose',
        heading: 'How to Run Your First Analysis in Four Steps',
        paragraphs: [
          'Open the **Markets** menu from the top-left icon to search any USDT pair, pin favorites, or switch between recent coins. Next, pick your analysis timeframe directly above the chart (`1D`, `4H`, `1H` for higher-timeframe trend; `15M`, `5M`, `1M` for lower-timeframe execution).',
          'Press **Analyze** to lock the structure and open the full zoomed-out channel view. From that moment, zooming or panning the chart never changes your active decision—it stays locked until you press **Re-Analyze**.',
        ],
      },
      {
        type: 'rules',
        title: 'Applied Workspace Sections',
        tone: 'gold',
        items: [
          {
            label: 'Top Header',
            detail:
              'Switch markets via the left menu, jump between Long-Term/Short-Term presets when available, or open this Trading Guide.',
          },
          {
            label: 'Workspace Tabs',
            detail:
              'Move between **Chart & Desk** (live trading view), **Recent Opportunities** (15M market scanner), and **Saved History** (tracked setups and reached targets).',
          },
          {
            label: 'Chart & Structure Bar',
            detail:
              'Read channels, key price levels, signals, and the live **Structure** strip showing timeframe flow and exact price position.',
          },
          {
            label: 'Decision Desk & Calculator',
            detail:
              'Review the active verdict, step-by-step action plan, Pool Health bar, and auto-filled Position & Leverage Calculator.',
          },
        ],
      },
    ],
    keyTakeaway:
      'Always choose your market and timeframe first, press Analyze once, and let the locked decision guide your patience.',
  },
  {
    number: '02',
    partLabel: 'Platform Basics',
    kicker: 'Chapter 02 · Chart Controls',
    title: 'Timeframes, Analyze Button & Chart Overlays',
    lead: 'Every button above the chart controls either your timeframe perspective, setup lock state, or what visual layers are drawn on the white stage.',
    blocks: [
      {
        type: 'table',
        title: 'Chart Action Button States',
        headers: ['Button Label', 'What It Means', 'Recommended Action'],
        rows: [
          [
            '**Analyze**',
            'Fresh pair or timeframe with no locked setup yet.',
            'Click once to inspect full structure and generate Entry, Target, and Stop levels.',
          ],
          [
            '**Re-Analyze**',
            'A setup is actively locked and tracking live price.',
            'Leave it locked while managing the trade; click Re-Analyze only when you want a fresh scan.',
          ],
          [
            '**Target Hit · Re-Analyze**',
            'Price reached the active setup target objective.',
            'Take or secure profits, then click to evaluate the next structure from the current level.',
          ],
          [
            '**Waiting Reversal**',
            'A counter-move reached its Form Target and is testing reversal.',
            'Stay patient; avoid chasing until a clean reversal structure confirms.',
          ],
        ],
      },
      {
        type: 'rules',
        title: 'Chart Overlays & View Tools',
        tone: 'neutral',
        items: [
          {
            label: 'Main Channel & Forming Channel',
            detail:
              'Toggle the dominant trend corridor and the shorter live counter-channel on or off cleanly.',
          },
          {
            label: 'Key Levels & Forming Trigger',
            detail:
              'Display right-axis price tags for **Peak**, **Low**, **Entry**, **Form Tgt**, **Target**, and **Stop**.',
          },
          {
            label: 'Chart Signals & Volume Bars',
            detail:
              'Show directional arrows, pivot touch labels (`T`), trap markers, and highlighted **Gold Vol** activity bars.',
          },
          {
            label: 'View Full & Fit Channel',
            detail:
              'Expand the chart across the full screen with **View Full**, or click **Fit Channel** in the bottom-left corner to snap back to the full channel overview.',
          },
        ],
      },
    ],
    keyTakeaway:
      'Use Fit Channel whenever you zoom in closely on a candle so you never lose sight of the Main Peak and Main Low boundaries.',
  },
  {
    number: '03',
    partLabel: 'Chart Reading',
    kicker: 'Chapter 03 · Channel Architecture',
    title: 'Reading Main & Forming Channels on the Chart',
    lead: 'The white chart separates long-horizon trend control (Main Channel) from immediate live counter-pressure (Forming Channel).',
    diagramId: 'chart-structure',
    diagramCaption:
      'Main Bearish Red Channel from Peak to Low with Forming Bullish Green dashed counter-channel and key right-axis tags.',
    blocks: [
      {
        type: 'twoCol',
        left: {
          title: 'Main Channel (Solid Lines)',
          tone: 'red',
          points: [
            'Drawn from **Main Peak** to **Main Low** in Red (Bearish) or Green (Bullish).',
            'Represents the dominant trend wave that controls the major **Entry**, **Stop**, and **Target** levels.',
            'Touch points marked **T** show where price respected the channel rails.',
          ],
        },
        right: {
          title: 'Forming Channel (Dashed Lines)',
          tone: 'green',
          points: [
            'Develops starting from **Live Start** against or inside the Main Channel.',
            'Shows where short-term counter buyers or sellers are currently pushing price.',
            'Defines **Form Entry** and **Form Target** levels used during counter-trend setups.',
          ],
        },
      },
      {
        type: 'prose',
        heading: 'What Gold Vol Bars Show You',
        paragraphs: [
          'At the bottom histogram, bright amber/gold volume bars (**Gold Vol**) highlight major climax spikes where heavy buying or selling entered near structural highs or lows. Clusters of Gold Vol near **Main Peak**, **Main Low**, or **Live Start** confirm institutional participation behind the move.',
        ],
      },
    ],
    keyTakeaway:
      'Trade with the Main Channel for high-conviction targets; only trade the Forming Channel with tight discipline when clearly signaled.',
  },
  {
    number: '04',
    partLabel: 'Chart Reading',
    kicker: 'Chapter 04 · Structure & Price Levels',
    title: 'Structure Bar & Key Price Tags',
    lead: 'Directly below the chart sits the Structure strip—your instant plain-English readout of trend flow, multi-timeframe alignment, and where price currently trades.',
    blocks: [
      {
        type: 'rules',
        title: 'Reading Each Field in the Structure Strip',
        tone: 'gold',
        items: [
          {
            label: 'Timeframe & Candle State',
            detail:
              'Shows active timeframe plus **Live Candle** (still forming—wait for close on breakouts) or **Closed Candle** (confirmed close).',
          },
          {
            label: 'Channel Flow (Main → Forming)',
            detail:
              'Displays whether the Forming wave aligns with Main (`BULLISH → BULLISH`) or pushes against it (`BEARISH → BULLISH`).',
          },
          {
            label: 'Timeframe Alignment',
            detail:
              'Summarizes whether higher timeframes (`1D–1H`) and lower timeframes (`15M–1M`) agree or diverge.',
          },
          {
            label: 'Price Position',
            detail:
              'Tells you plainly where price sits right now—for example, `Inside Main Entry Zone | Below Forming Trigger`.',
          },
        ],
      },
      {
        type: 'table',
        title: 'Right-Axis Price Tag Reference',
        headers: ['Chart Tag', 'Role on Trade', 'How to Use It'],
        rows: [
          ['**Peak / Low**', 'Outer anchor boundaries of the Main Channel.', 'Structural reference points; full invalidation boundary.'],
          ['**Entry**', 'Primary Main trigger level.', 'Wait for candle close confirmation beyond Entry for trend trades.'],
          ['**Form Entry / Form Tgt**', 'Forming counter-channel trigger and exit band.', 'Used only when trading a signaled **RISKY** counter setup.'],
          ['**Stop**', 'Suggested invalidation stop-loss level.', 'Always check Stop against your Liquidation price before entering.'],
          ['**Target**', 'Primary Main profit objective.', 'Scale out or close full position when price reaches Target.'],
        ],
      },
    ],
    keyTakeaway:
      'Never guess where price is located—read Price Position in the Structure strip before clicking into any order.',
  },
  {
    number: '05',
    partLabel: 'Pool & Confirmation',
    kicker: 'Chapter 05 · Volume Pool',
    title: 'What Is a Volume Pool & How to Read Pool Health',
    lead: 'A Volume Pool compares the trading strength behind the dominant Main wave against the live counter-pressure trying to reverse it.',
    diagramId: 'volume-pool-guide',
    diagramCaption:
      'Main Supply/Demand Pool vs Forming Pool Health progress bar, showing the Drained, Building, and Confirmed zones.',
    blocks: [
      {
        type: 'prose',
        heading: 'Supply Pool vs Demand Pool in Simple Terms',
        paragraphs: [
          'When a **Main Bearish** move finishes, it leaves behind a **Main Supply Pool** (the total selling vs buying volume created during that downward wave). When a **Main Bullish** move finishes, it leaves behind a **Main Demand Pool**.',
          'As new candles build inside the **Forming Channel**, BLACKMONEY tracks whether fresh counter-buyers or counter-sellers are strong enough to overpower that Main Pool. You can click **Count Live** at any time to refresh the live candle volume tally.',
        ],
      },
      {
        type: 'table',
        title: 'Reading the Forming Pool Progress Bar',
        headers: ['Pool Reading', 'Visual State', 'What It Means for Your Trade'],
        rows: [
          [
            '**Drained (≤ 30%)**',
            'Red zone · Low bar fill',
            'Counter pressure is weak. Supports Main trend continuation or careful **RISKY** counter setups back toward Form Target.',
          ],
          [
            '**Building (30%–70%)**',
            'Amber/Gold zone',
            'Counter buyers or sellers are building momentum, but full reversal is **not yet confirmed**. Watch patiently.',
          ],
          [
            '**Confirmed (70%+)**',
            'Green zone · Threshold Met',
            'Volume confirmation is met. When paired with a confirmed candle close, supports full **LONG** or **SHORT** execution.',
          ],
        ],
      },
    ],
    keyTakeaway:
      'Price alone can fake a breakout; Pool Health tells you whether real volume backs the move or if the push is running empty.',
  },
  {
    number: '06',
    partLabel: 'Pool & Confirmation',
    kicker: 'Chapter 06 · Trap Protection',
    title: 'Trap Sweeps, Wick Spikes & Candle Close Rules',
    lead: 'One of the fastest ways traders lose money is buying or selling a mid-candle wick spike that reverses before the candle closes.',
    diagramId: 'trap-vs-close',
    diagramCaption:
      'Left: Wick sweep leaves a trap signal while the body closes inside. Right: Full body close confirms the break.',
    blocks: [
      {
        type: 'rules',
        title: 'Chart Signal Status Labels Explained',
        tone: 'amber',
        items: [
          {
            label: 'Bullish / Bearish Trap Sweep',
            detail:
              'Price swept quickly above resistance or below support and snapped back inside. Treat as a warning against chasing the false move.',
          },
          {
            label: 'Wick Sweep',
            detail:
              'A sharp wick tested beyond a key boundary without holding a body close. Wait for the candle to finish.',
          },
          {
            label: 'Breakout',
            detail:
              'Price closed cleanly outside the channel boundary with sustained follow-through.',
          },
          {
            label: 'Clean Structure',
            detail:
              'No abnormal trap wicks detected; normal structure and Pool Health rules apply.',
          },
        ],
      },
      {
        type: 'callout',
        title: 'Trigger Confirmed vs Awaiting Candle Close',
        tone: 'gold',
        body: 'In the Decision Desk banner, **Awaiting Candle Close** means price is testing or floating near a trigger without a confirmed candle close beyond Entry. **Trigger Confirmed** means a candle has closed past the active Entry trigger. Always respect **Awaiting Candle Close** during Watch states.',
      },
    ],
    keyTakeaway:
      'Wait for a closed candle beyond Entry plus Pool confirmation—never enter solely on an unclosed wick.',
  },
  {
    number: '07',
    partLabel: 'Trading Playbook',
    kicker: 'Chapter 07 · Confirmed Decisions',
    title: 'How to Trade Confirmed LONG & SHORT Verdicts',
    lead: 'A plain LONG or SHORT verdict appears only when Structure, Candle Close, and Pool Confirmation align together.',
    blocks: [
      {
        type: 'twoCol',
        left: {
          title: 'Executing a Confirmed LONG',
          tone: 'green',
          points: [
            '**Checklist**: Decision shows **LONG**, `Trigger Confirmed`, and Pool shows `Confirmed`.',
            '**Entry**: Enter near the displayed Entry level or on a clean pullback above it.',
            '**Stop-Loss**: Respect the Stop level below structural support.',
            '**Target**: Exit or trail toward the displayed green Target.',
          ],
        },
        right: {
          title: 'Executing a Confirmed SHORT',
          tone: 'red',
          points: [
            '**Checklist**: Decision shows **SHORT**, `Trigger Confirmed`, and Pool shows `Confirmed`.',
            '**Entry**: Enter near the displayed Entry level or on a failed bounce below it.',
            '**Stop-Loss**: Respect the Stop level above structural resistance.',
            '**Target**: Take profit at the displayed Target level.',
          ],
        },
      },
      {
        type: 'checklist',
        title: 'Pre-Entry Confirmation Check',
        items: [
          'Decision Verdict reads **LONG** or **SHORT** (not Watch, Avoid, or Missed Entry).',
          'Execution banner shows **Trigger Confirmed** and Pool **Confirmed**.',
          'Position Calculator Risk-to-Reward is favorable and Liquidation sits safely past Stop-Loss.',
        ],
      },
    ],
    keyTakeaway:
      'Confirmed LONG and SHORT verdicts are your primary A-grade trades—full confirmation means no guessing.',
  },
  {
    number: '08',
    partLabel: 'Trading Playbook',
    kicker: 'Chapter 08 · Counter-Trend Setups',
    title: 'How to Trade RISKY SHORT & RISKY LONG',
    lead: 'When price trades inside a Forming Channel against the Main trend without full reversal volume, BLACKMONEY may flag a controlled counter setup.',
    diagramId: 'risky-counter-play',
    diagramCaption:
      'RISKY SHORT trades the short-term drop from Form Short Entry back toward Form Target inside a broader bearish structure.',
    blocks: [
      {
        type: 'prose',
        heading: 'Understanding Exactly What Happens on Screen',
        paragraphs: [
          'Suppose the **Main** channel is **Bearish** while the **Forming** channel bounced upward, pushing price up near **Main Entry** where **Form Short Entry** sits slightly below or inside the zone. If counter buying stays weak (Pool drained) and price drops under the Forming trigger, the chart clearly labels **RISKY SHORT** with **Form Short Entry** and **Form Tgt**.',
          'The reverse applies to **RISKY LONG**: trading a controlled upward bounce toward **Form High** when downside pressure is exhausted, while keeping your stop tight.',
        ],
      },
      {
        type: 'rules',
        title: 'Strict Rules for Any RISKY Verdict',
        tone: 'red',
        items: [
          {
            label: 'Cut Position Size',
            detail:
              'Use smaller margin and conservative leverage compared to a confirmed trend trade.',
          },
          {
            label: 'Exit at Form Target',
            detail:
              'Book profits at **Form Tgt** (**Form Low** on a Risky Short, **Form High** on a Risky Long). Do not get greedy.',
          },
          {
            label: 'Respect Hard Stop',
            detail:
              'Never widen your Stop-Loss. If price closes strongly above Main Entry / Stop, exit immediately.',
          },
          {
            label: 'Watch Pool Health',
            detail:
              'If you click **Count Live** and see Forming Pool strength climbing rapidly toward confirmation, tighten your stop or exit early.',
          },
        ],
      },
    ],
    keyTakeaway:
      'Risky setups are tactical scalp/swing plays with a fixed Form Target exit—always size down and never turn a Risky trade into a bag-hold.',
  },
  {
    number: '09',
    partLabel: 'Trading Playbook',
    kicker: 'Chapter 09 · Patience States',
    title: 'Handling WATCH LONG, WATCH SHORT & WATCH REVERSAL',
    lead: 'Most profitable trading happens while waiting. Watch verdicts keep you prepared at the exact trigger level without entering too early.',
    blocks: [
      {
        type: 'table',
        title: 'How to Act on Each Watch Verdict',
        headers: ['Verdict', 'Why It Is Displayed', 'Exact Action to Take'],
        rows: [
          [
            '**WATCH LONG**',
            'Price is nearing a bullish trigger or building Pool support, while candle/pool confirmation is incomplete.',
            'Prepare your order parameters in the Calculator. Wait for **Trigger Confirmed** and **Pool Confirmed** before entering.',
          ],
          [
            '**WATCH SHORT**',
            'Price is testing resistance or Forming breakdown zone without full confirmation yet.',
            'Wait for a clean bearish candle close and confirming Pool pressure—never sell blindly into support.',
          ],
          [
            '**WATCH REVERSAL**',
            'Price reached the Forming Counter Target (`Form Low` / `Form High`) and the analyze button reads `Waiting Reversal`.',
            'If you were in a counter trade, secure profits now. Stay flat and watch whether price reverses with Main direction or breaks through.',
          ],
        ],
      },
      {
        type: 'callout',
        title: 'Discipline Rule for Watch Verdicts',
        tone: 'amber',
        body: 'If the Decision Desk displays WATCH, your edge has not triggered yet. Use **Count Live** as candles close to monitor Pool shift without clicking Buy or Sell prematurely.',
      },
    ],
    keyTakeaway:
      'A Watch state is not a missed opportunity—it is a shield protecting you from entering before confirmation.',
  },
  {
    number: '10',
    partLabel: 'Trading Playbook',
    kicker: 'Chapter 10 · Capital Protection',
    title: 'When to Stand Aside: AVOID, CONSOLIDATE, MISSED & NEUTRAL',
    lead: 'Knowing when NOT to trade protects both your capital and your win rate.',
    blocks: [
      {
        type: 'rules',
        title: 'Stand-Down Verdicts & Required Behavior',
        tone: 'neutral',
        items: [
          {
            label: 'AVOID SHORT / AVOID LONG',
            detail:
              'Counter pool pressure is weak while the opposing side still holds healthy control, or a trap risk is active. Do not force a trade against healthy control.',
          },
          {
            label: 'CONSOLIDATE',
            detail:
              'Price is moving sideways inside the Forming range with balanced or indecisive flow. Stay flat until price breaks and closes cleanly outside the range.',
          },
          {
            label: 'MISSED ENTRY',
            detail:
              'Price has already completed most of the move toward Target since entry. Chasing now gives poor Risk-to-Reward—wait for a pullback or pick another coin.',
          },
          {
            label: 'NEUTRAL / INVALIDATED',
            detail:
              'Either structure is balanced with no directional edge, or the prior stop/invalidation boundary broke. Step out and click **Re-Analyze** or open **Recent Opportunities**.',
          },
        ],
      },
    ],
    keyTakeaway:
      'Flat is a position. Skipping AVOID, CONSOLIDATE, and MISSED ENTRY setups leaves capital ready for clean A-grade triggers.',
  },
  {
    number: '11',
    partLabel: 'Multi-Timeframe & Tools',
    kicker: 'Chapter 11 · Finding & Tracking Setups',
    title: 'Multi-Timeframe Alignment, Recent Opportunities & History',
    lead: 'Combine higher-timeframe direction with lower-timeframe timing, and use the scanner and history tabs to manage your active watchlist.',
    blocks: [
      {
        type: 'twoCol',
        left: {
          title: 'Top-Down Timeframe Routine',
          tone: 'gold',
          points: [
            'Check **4H / 1H** first to identify the macro Main Channel direction and major Peak/Low boundaries.',
            'Drop to **15M** (or **5M**) to time your Entry trigger and Pool confirmation.',
            'Highest-quality trades occur when **Timeframe Alignment** confirms both Higher and Lower timeframes agree.',
          ],
        },
        right: {
          title: 'Opportunities & Saved History',
          tone: 'green',
          points: [
            '**Recent Opportunities**: Scans live 15M markets to highlight pairs with active setups or building Pool momentum—click any row to load and analyze it.',
            '**Saved History**: Logs your analyzed pairs with live status (`TRACKING`, `WAITING REVERSAL`, `TARGET REACHED`) so you can review outcomes cleanly.',
            'Click **Pause** on the Decision Desk if you want to stop tracking a setup.',
          ],
        },
      },
    ],
    keyTakeaway:
      'Use 1D/4H/1H to know the major tide, 15M to execute cleanly, and Recent Opportunities when your primary pair is Consolidating.',
  },
  {
    number: '12',
    partLabel: 'Risk & Execution',
    kicker: 'Chapter 12 · Sizing & Checklist',
    title: 'Position & Leverage Calculator and Pre-Trade Checklist',
    lead: 'Never place a leveraged order without checking Dollar Risk, Risk-to-Reward ratio, and Isolated Liquidation distance first.',
    diagramId: 'calculator-risk',
    diagramCaption:
      'Auto-filled Calculator order of levels: Liquidation must always sit safely outside your Stop-Loss.',
    blocks: [
      {
        type: 'rules',
        title: 'Using the Applied Position Calculator',
        tone: 'gold',
        items: [
          {
            label: 'Strategy Rules vs Live Price',
            detail:
              'Direction, Entry, Target, and Stop-Loss auto-fill from the active strategy. Switch between **Strategy Rules** (planned trigger price) and **Live Price** (current market execution) anytime, or press **Reset** to restore rules.',
          },
          {
            label: 'Margin & Leverage (1x–50x)',
            detail:
              'Select or enter your Margin (USDT) and Leverage multiplier to preview total Position Size and coin quantity.',
          },
          {
            label: 'Profit, Max Loss & R:R Ratio',
            detail:
              'Check **Est. Profit** vs **Max Loss** before trading. Aim for setups where potential reward clearly outweighs stop-loss risk.',
          },
          {
            label: 'Liquidation Safety Rule',
            detail:
              'Always verify that **Isolated Liquidation** sits well beyond your **Stop-Loss**. If the calculator warns you that liquidation sits inside your stop, lower your leverage immediately.',
          },
        ],
      },
      {
        type: 'checklist',
        title: 'Final 6-Point Pre-Trade Checklist',
        items: [
          'Opened coin in Chart & Desk, pressed Analyze, and reviewed the full Peak-to-Low channel.',
          'Verified Timeframe Alignment and True Price Position in the Structure bar.',
          'Confirmed Verdict is actionable (`LONG`, `SHORT`, or reduced-size `RISKY LONG/SHORT`)—not Watch or Avoid.',
          'Checked Candle Close status and refreshed Forming Pool Health with Count Live.',
          'Verified there is no active Trap Wick warning or Missed Entry chase.',
          'Confirmed Margin, Leverage, Stop-Loss, and safe Liquidation distance in the Position Calculator.',
        ],
      },
    ],
    keyTakeaway:
      'Strategy finds the level; position sizing and stop-loss discipline keep you in the game long term.',
  },
];
