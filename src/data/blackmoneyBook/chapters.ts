import type { GuideChapter } from './types';

export const BLACKMONEY_GUIDE_CHAPTERS: GuideChapter[] = [
  {
    slug: 'introduction',
    number: '01',
    group: 'Getting Started',
    shortLabel: 'Introduction',
    title: 'Welcome to EthicX Analysis',
    lead: 'EthicX Analysis turns live crypto price action into clear trading decisions so you can plan calmly instead of guessing.',
    diagramId: 'platform-architecture',
    diagramCaption:
      'Figure 1.1 — Live market prices flow through our private analysis engine to give you clear decisions, key price levels, and 15-minute opportunities.',
    blocks: [
      {
        type: 'prose',
        id: 'purpose',
        heading: 'How the Platform Helps You',
        paragraphs: [
          'Most trading mistakes happen when people enter too early, chase late candles, or trade without a clear stop-loss. EthicX Analysis keeps every chart simple by showing a direct verdict, key reference levels, and a risk calculator in one place.',
          'All calculations behind the scenes stay private. You only see clean, easy-to-read results that help you decide when to wait, when to prepare, and when to stand aside.',
        ],
      },
      {
        type: 'twoCol',
        id: 'roles',
        title: 'What the Platform Does vs. What You Do',
        left: {
          title: 'EthicX Analysis Provides',
          tone: 'gold',
          points: [
            'Clear decisions for major USDT crypto pairs.',
            'Key price levels and market summaries in plain English.',
            'A daily History log that tracks every coin you analyze.',
            'A built-in calculator to check risk before you enter.',
          ],
        },
        right: {
          title: 'You Control',
          tone: 'neutral',
          points: [
            'Choosing which coins and timeframes to review.',
            'Deciding how much margin and leverage to risk.',
            'Placing and managing trades on your own exchange.',
            'Following your stop-loss and daily loss limits.',
          ],
        },
      },
      {
        type: 'callout',
        id: 'disclaimer',
        title: 'Important Notice',
        tone: 'amber',
        body: 'EthicX Analysis is an analysis and learning tool. It does not place trades, hold your funds, or guarantee profits.',
      },
    ],
    keyTakeaway:
      'Use EthicX Analysis to stay patient and organized—your risk and trade execution are always in your hands.',
  },
  {
    slug: 'daily-reset',
    number: '02',
    group: 'Getting Started',
    shortLabel: 'Daily Cycle & History',
    title: 'Using the Chart & Daily Reset',
    lead: 'Each coin and timeframe can be analyzed once per UTC day. Your result stays locked until the day ends, then resets automatically at 00:00 UTC.',
    diagramId: 'daily-lock-cycle',
    diagramCaption:
      'Figure 2.1 — Once you click Analyze, your result stays locked with no re-analyze during the same day. At 00:00 UTC, History clears and you can analyze fresh.',
    blocks: [
      {
        type: 'prose',
        id: 'why-locked',
        heading: 'No Re-Analyze During the Same Day',
        paragraphs: [
          'When you click **Analyze**, EthicX Analysis saves your decision, Entry, Stop-Loss, and Target for the rest of the current UTC day. There is **no re-analyze** button during that day—this keeps you focused on one steady plan instead of reacting to every small candle.',
          'Scrolling, zooming, or checking other coins never changes your saved setup. You can review all your analyzed pairs inside **History** anytime until midnight UTC.',
        ],
      },
      {
        type: 'prose',
        id: 'utc-reset',
        heading: 'How History Resets at 00:00 UTC',
        paragraphs: [
          'At **00:00 UTC** every day, **History** clears automatically and all daily locks unlock. As soon as the new UTC day starts, you can analyze any chart again for fresh market conditions.',
        ],
      },
      {
        type: 'table',
        id: 'main-pages',
        title: 'Main Pages',
        headers: ['Page', 'What It Does'],
        rows: [
          ['**Markets**', 'Search USDT coins, pin favorites, and switch pairs quickly.'],
          ['**Chart**', 'View live prices, select timeframes (`1D` to `1M`), and run **Analyze**.'],
          ['**History**', 'Shows coins analyzed today with live progress. Resets every day at **00:00 UTC**.'],
          ['**Profile**', 'Complete verification, claim **Tasks**, invite your **Team**, and view **Rewards**.'],
        ],
      },
    ],
    keyTakeaway:
      'Analyze each pair once with intention, track it in History all day, and come back after 00:00 UTC for the next fresh analysis.',
  },
  {
    slug: 'timeframes',
    number: '03',
    group: 'Trading Decisions',
    shortLabel: 'Timeframes',
    title: 'Reading Timeframes & Market Summary',
    lead: 'Check the bigger picture first so you know the main direction before looking at shorter timeframes.',
    diagramId: 'mtf-alignment',
    diagramCaption:
      'Figure 3.1 — Read from the top down: higher timeframes show the main trend, while lower timeframes help with entry timing.',
    blocks: [
      {
        type: 'prose',
        id: 'top-down',
        heading: 'Start High, Then Zoom In',
        paragraphs: [
          'Short-term moves are easier to trust when they agree with the larger trend. If `4H` is moving strongly down, be careful with a quick `5M` bounce—it may only be a short pause.',
          'Check `1D` or `4H` for the main direction, look at `1H` to see if momentum is holding up, and use `15M` or `5M` only to refine your entry and stop-loss.',
        ],
      },
      {
        type: 'rules',
        id: 'summary-fields',
        title: 'What the Market Summary Shows',
        tone: 'blue',
        items: [
          {
            label: 'Trend',
            detail: 'Shows the current main direction and whether a new shift is starting to form.',
          },
          {
            label: 'Price Position',
            detail: 'Shows where price sits right now—avoid chasing moves that are already stretched.',
          },
          {
            label: 'Key Levels',
            detail: 'Highlights important price areas where buyers or sellers often react.',
          },
          {
            label: 'Momentum & Checklist',
            detail: 'Helps you confirm whether conditions support patience or action before you enter.',
          },
        ],
      },
    ],
    keyTakeaway:
      'If higher and lower timeframes disagree, trade smaller or wait until they point the same way.',
  },
  {
    slug: 'decisions',
    number: '04',
    group: 'Trading Decisions',
    shortLabel: 'Trading Decisions',
    title: 'Understanding Trading Decisions',
    lead: 'Every decision tells you clearly whether to act, wait, use caution, or stay out—in plain language.',
    diagramId: 'signal-lifecycle',
    diagramCaption:
      'Figure 4.1 — How setups progress from Neutral to Watch, then into a confirmed move or a clear stand-aside call.',
    blocks: [
      {
        type: 'table',
        id: 'verdict-table',
        title: 'What Each Decision Means',
        headers: ['Decision', 'Meaning', 'Best Action'],
        rows: [
          ['**LONG / SHORT**', 'Confirmed direction with clear Entry, Stop, and Target.', 'Check your risk in the calculator before entering.'],
          ['**RISKY LONG / SHORT**', 'Higher-risk move against the main flow or volatile price.', 'Use much smaller size or wait for confirmation.'],
          ['**WATCH**', 'Price is near a key area but not ready yet.', 'Wait patiently for confirmation before acting.'],
          ['**AVOID**', 'Market structure is unclear or risk is too high.', 'Stay out and check a cleaner coin.'],
          ['**MISSED**', 'Price already moved far past the entry zone.', 'Do not chase it—wait for the next setup.'],
          ['**NEUTRAL**', 'No clear direction right now.', 'Protect your balance and stand aside.'],
        ],
      },
      {
        type: 'rules',
        id: 'status-updates',
        title: 'Live Tracking Updates',
        tone: 'gold',
        items: [
          {
            label: 'In Progress',
            detail: 'History tracks live price against your locked Entry, Stop-Loss, and Target during the current UTC day.',
          },
          {
            label: 'Invalidated',
            detail: 'Price broke the key level behind the idea. Exit or avoid entering instead of hoping it recovers.',
          },
          {
            label: 'Target Hit',
            detail: 'The planned goal was reached. Do not jump in late at the same price after the move is done.',
          },
        ],
      },
    ],
    keyTakeaway:
      'Waiting during Neutral, Watch, Avoid, or Missed is smart trading—you only need clean setups.',
  },
  {
    slug: 'risk',
    number: '05',
    group: 'Trading Decisions',
    shortLabel: 'Risk & Sizing',
    title: 'Risk Management & Calculator',
    lead: 'Decide how much you are willing to lose before thinking about profit. Use the calculator on every trade.',
    diagramId: 'risk-geometry',
    diagramCaption:
      'Figure 5.1 — Safe level order for a Long trade. Liquidation must stay well beyond your Stop-Loss.',
    blocks: [
      {
        type: 'prose',
        id: 'calculator-intro',
        heading: 'Plan Every Trade Before Entering',
        paragraphs: [
          'The **Position Calculator** turns your saved Entry, Stop-Loss, and Target into exact USDT numbers. You can keep the saved levels or switch to **Live Price** to see how current price changes your risk.',
          'Always choose your max loss first, then adjust leverage so liquidation stays safely outside your stop-loss.',
        ],
      },
      {
        type: 'rules',
        id: 'calc-fields',
        title: 'Calculator Fields Explained',
        tone: 'green',
        items: [
          {
            label: 'Margin & Leverage',
            detail: 'Enter your margin (USDT) and leverage (`1x–50x`) to see your full position size.',
          },
          {
            label: 'Est. Profit & Max Loss',
            detail: 'Shows how much you could gain at Target or lose at Stop-Loss before opening a trade.',
          },
          {
            label: 'Reward-to-Risk (R:R)',
            detail: 'Compares potential reward to risk. Look for setups where reward is larger than risk.',
          },
          {
            label: 'Liquidation Price',
            detail: 'The price where an isolated trade is closed by force. Lower leverage if it is close to Stop-Loss.',
          },
        ],
      },
      {
        type: 'checklist',
        id: 'before-entering',
        title: 'Quick Checklist Before You Trade',
        items: [
          'Check that the decision is **LONG** or **SHORT** (use smaller size if marked **RISKY**).',
          'Check that the higher timeframe supports the same direction.',
          'Confirm Stop-Loss is set and Liquidation is safely beyond it.',
          'Confirm Max Loss fits comfortably inside your daily risk limit.',
        ],
      },
    ],
    keyTakeaway:
      'Keep losses small and predictable—never raise leverage just to chase bigger numbers.',
  },
  {
    slug: 'rewards',
    number: '06',
    group: 'Account & Plans',
    shortLabel: 'Verification & Rewards',
    title: 'Verification, Credits & Vault',
    lead: 'One-time WhatsApp verification keeps accounts genuine, unlocks full analysis tools, and powers referral rewards.',
    diagramId: 'vault-blueprint',
    diagramCaption:
      'Figure 6.1 — Verified referrals earn Credits and Gems. Advance referrals earn Diamonds in your Rewards Vault.',
    blocks: [
      {
        type: 'prose',
        id: 'verify-guide',
        heading: 'How to Verify Your Account',
        paragraphs: [
          'Open **Profile** and tap **Verify Account** to send a quick confirmation message on WhatsApp from the phone number linked to your account. This keeps referral rewards and future airdrop allocations fair for real users.',
          'If your request is still pending review, you can send a follow-up after 24 hours.',
        ],
      },
      {
        type: 'table',
        id: 'task-rewards',
        title: 'Task Rewards',
        headers: ['Task', 'How to Earn', 'Reward'],
        rows: [
          ['**Welcome Bonus**', 'Given automatically when you sign up', '+3'],
          ['**Daily Check-In**', 'Claim once every UTC day in **Profile → Tasks**', '+3 / day'],
          ['**Follow WhatsApp**', 'One-time official channel task', '+3'],
          ['**Invite 3 Milestone**', 'Have three verified members on your team', '+10'],
        ],
      },
      {
        type: 'table',
        id: 'referral-rewards',
        title: 'Referral Rewards',
        headers: ['Reward', 'Requirement', 'Bonus'],
        rows: [
          ['**Credits**', 'Verified referral', '+2'],
          ['**Gems**', 'Verified referral', '+1'],
          ['**Diamonds**', 'Advance referral', '+5'],
        ],
      },
      {
        type: 'callout',
        id: 'vault-info',
        title: 'Rewards Vault',
        tone: 'blue',
        body: 'Credits are used for daily analyses. Gems and Diamonds are saved in **Profile → Rewards** for upcoming airdrop allocations and community rewards.',
      },
    ],
    keyTakeaway:
      'Share your referral link with real traders to earn Credits for daily use and Vault assets for the future.',
  },
  {
    slug: 'plans',
    number: '07',
    group: 'Account & Plans',
    shortLabel: 'Plans & Advance',
    title: 'Account Tiers & Advance',
    lead: 'Choose the access level that fits how you trade, from basic summaries to unlimited daily analyses and live 15-minute setups.',
    diagramId: 'tier-architecture',
    diagramCaption:
      'Figure 7.1 — Three clear account tiers: Unverified, Verified, and Advance.',
    blocks: [
      {
        type: 'table',
        id: 'compare-tiers',
        title: 'Compare Plans',
        headers: ['Feature', 'Unverified', 'Verified', 'Advance'],
        rows: [
          ['**Chart Analysis**', 'Locked', '1 credit each', '**Unlimited**'],
          ['**Market Summary**', 'Basic', 'Full', 'Full'],
          ['**Signals & Calculator**', 'Locked', 'Included', 'Included'],
          ['**Chart Overlays**', 'Locked', 'Locked', '**Included**'],
          ['**15M Opportunities**', 'Locked', 'Locked', '**Included**'],
        ],
      },
      {
        type: 'rules',
        id: 'advance-features',
        title: 'What Advance Unlocks',
        tone: 'gold',
        items: [
          {
            label: 'Unlimited Analyses',
            detail: 'Analyze every coin and timeframe each UTC day with no credit deductions.',
          },
          {
            label: 'Chart Overlays',
            detail: 'Show or hide structural lines and key price zones directly on your chart.',
          },
          {
            label: '15M Opportunities',
            detail: 'See live qualifying 15-minute setups automatically without searching coin by coin.',
          },
        ],
      },
      {
        type: 'callout',
        id: 'how-to-upgrade',
        title: 'How to Activate Advance',
        tone: 'gold',
        body: 'Open **Advance** from the top menu, message our official WhatsApp team for an activation code, and enter your code to unlock every feature right away.',
      },
    ],
    keyTakeaway:
      'Verified accounts get full daily tools; Advance adds unlimited analyses, chart overlays, and live 15-minute opportunities.',
  },
];
