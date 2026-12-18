import type { GuideChapter } from './types';

export const BLACKMONEY_GUIDE_CHAPTERS: GuideChapter[] = [
  {
    number: '01',
    shortLabel: 'Start',
    partLabel: 'Beginner Basics',
    kicker: '',
    title: 'Getting Started on BLACKMONEY',
    lead: 'Learn how to choose a market, run an analysis, and read your trade plan without guesswork.',
    diagramId: 'platform-overview',
    diagramCaption:
      'Simple four-step flow: pick a coin, select a timeframe, run Analyze, and review your position plan.',
    blocks: [
      {
        type: 'prose',
        heading: 'How the Workspace Works',
        paragraphs: [
          'BLACKMONEY organizes live crypto prices, chart analysis, trade readiness verdicts, and risk sizing inside one compact workspace.',
          'Open the **Markets** menu in the top-left to search any USDT pair or pin favorites. Pick your timeframe—higher intervals (`1D`, `4H`, `1H`) for broader direction, or shorter intervals (`15M`, `5M`, `1M`) for near-term timing—and click **Analyze** once to lock your active setup.',
        ],
      },
      {
        type: 'table',
        title: 'Main Workspace Tools',
        headers: ['Feature', 'What It Does'],
        rows: [
          ['**Markets Menu**', 'Browse USDT markets, switch active pairs quickly, or save coins to Favorites.'],
          ['**Analyze / Re-Analyze**', 'Evaluates live market conditions and locks Entry, Stop-Loss, and Target levels on screen.'],
          ['**History**', 'Keeps a daily UTC log of your analyzed pairs along with live progress updates.'],
          ['**Profile**', 'Check your Balance, complete Account Verification, view Team referrals, and track your Rewards Vault.'],
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '02',
    shortLabel: 'Risk',
    partLabel: 'Decisions & Safety',
    kicker: '',
    title: 'Reading Verdicts & Managing Risk',
    lead: 'Know when a setup is ready, when patience is required, and how to size every position safely before entering.',
    diagramId: 'decision-risk',
    diagramCaption:
      'Verdict meanings and safe Position Calculator ordering: keep Liquidation well outside your Stop-Loss.',
    blocks: [
      {
        type: 'table',
        title: 'Decision Status Guide for Beginners',
        headers: ['Status', 'Meaning', 'Recommended Action'],
        rows: [
          ['**LONG / SHORT**', 'Confirmed directional setup with defined levels.', 'Review Entry, Stop-Loss, and Target in the Calculator before placing an order.'],
          ['**RISKY LONG / SHORT**', 'Higher-risk counter move requiring caution.', 'Use smaller position size and tighter discipline, or wait for a confirmed setup.'],
          ['**WATCH**', 'Market is approaching a key decision area.', '**Wait.** Do not enter early—monitor until confirmation completes.'],
          ['**AVOID / MISSED / NEUTRAL**', 'Conditions are unclear, late, or unfavorable.', 'Stand aside and protect your capital until a cleaner opportunity appears.'],
        ],
      },
      {
        type: 'rules',
        title: 'Position Calculator Essentials',
        tone: 'gold',
        items: [
          {
            label: 'Strategy Rules vs Live Price',
            detail: 'Auto-fills Entry, Stop, and Target from the active analysis, or switches to Live Price anytime.',
          },
          {
            label: 'Margin & Leverage',
            detail: 'Enter your margin (USDT) and leverage (`1x–50x`) to preview Position Size, Est. Profit, Max Loss, and Reward-to-Risk (`R:R`).',
          },
          {
            label: 'Liquidation Guardrail',
            detail: 'Always make sure **Isolated Liquidation** sits safely beyond your **Stop-Loss**. If it is too close, lower your leverage.',
          },
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '03',
    shortLabel: 'Verify',
    partLabel: 'Security & Trust',
    kicker: '',
    title: 'Purpose of Account Verification',
    lead: 'Daily Check-In, Tasks, and Public Market Brief analysis are open right away—WhatsApp verification protects real users and activates referral rewards.',
    diagramId: 'verification-flow',
    diagramCaption:
      'One-time WhatsApp verification confirms genuine account ownership without locking Check-In, Tasks, or Public Market Brief.',
    blocks: [
      {
        type: 'rules',
        title: 'Why Verification Matters',
        tone: 'green',
        items: [
          {
            label: 'One Real Person, One Account',
            detail: 'Stops duplicate signups and fake accounts from farming referral or Airdrop rewards.',
          },
          {
            label: 'Unlocks Referral Credit & Gem Rewards',
            detail: 'Your referral bonuses (`+2 Credits` & `+1 Gem`) are only issued when invited users pass Verification.',
          },
          {
            label: 'Does Not Unlock Full Advance Access',
            detail: 'WhatsApp-verified accounts keep the focused **Public Mode** features (Credits + Market Brief). **Advance Mode** is required for full unlimited access.',
          },
        ],
      },
      {
        type: 'rules',
        title: 'How to Complete Verification',
        tone: 'gold',
        items: [
          {
            label: 'Step 1 · Open Profile',
            detail: 'Go to the **Profile** tab and locate the **Account Verification** card.',
          },
          {
            label: 'Step 2 · Send From Registered Phone',
            detail: 'Tap **Verify Account** to send your confirmation message to our official WhatsApp desk from your **registered mobile number**.',
          },
          {
            label: 'Step 3 · Verified Identity Badge',
            detail: 'Once confirmed, your profile receives Verified status while Public Credits & Check-In continue smoothly.',
          },
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '04',
    shortLabel: 'Rewards',
    partLabel: 'Credits, Gems & Diamonds',
    kicker: '',
    title: 'Credits, Gems & Diamonds Explained',
    lead: 'Understand how analysis Credits work and how your Team referrals earn Credits, Verified Gems, and Advance Diamonds.',
    diagramId: 'rewards-vault',
    diagramCaption:
      'Strict locked rules: +2 Credits & +1 Gem per Verified Referral, and +5 Diamonds per Advance Referral.',
    blocks: [
      {
        type: 'table',
        title: 'Earning Credits (For Running Public Analyses)',
        headers: ['Source', 'Requirement', 'Reward'],
        rows: [
          ['**Welcome Bonus**', 'Automatic upon creating your account.', '**+3 Credits**'],
          ['**Daily Check-In**', 'Open to all accounts · Claim once every UTC day.', '**+3 Credits / day**'],
          ['**Follow WhatsApp**', 'Open to all accounts · One-time official channel task.', '**+3 Credits**'],
          ['**Verified Referral**', 'Strict rule: invited user must **pass Verification**.', '**+2 Credits** each'],
          ['**Invite 3 Verified Milestone**', 'Have **3 verified users** in your Team.', '**+10 Credits** Bonus'],
        ],
      },
      {
        type: 'rules',
        title: 'Gems & Diamonds Vault (Locked Strict Rules)',
        tone: 'blue',
        items: [
          {
            label: '+1 Gem · Verified Referral',
            detail: 'Awarded strictly when a user who joined with your referral code **passes Account Verification** (alongside your `+2 Credits`).',
          },
          {
            label: '+5 Diamonds · Advance Referral',
            detail: 'Awarded strictly when any referred member activates **Advance Mode** on their account.',
          },
          {
            label: 'Future Rewards & Airdrop',
            detail: 'Every Gem and Diamond is stored securely in your **Rewards Vault** ledger for upcoming Airdrop allocations and ecosystem rewards.',
          },
        ],
      },
    ],
    keyTakeaway: '',
  },
  {
    number: '05',
    shortLabel: 'Advance',
    partLabel: 'Membership Tiers',
    kicker: '',
    title: 'Benefits of Advance Mode',
    lead: 'Public Mode (both unverified and verified) provides the Market Brief desk using Credits, while Advance Mode unlocks full unlimited access with zero credits needed.',
    diagramId: 'advance-benefits',
    diagramCaption:
      'Clear comparison: Public Mode shows the Market Brief desk with Credits vs. Advance Mode Full Unlimited Access.',
    blocks: [
      {
        type: 'twoCol',
        left: {
          title: 'Public Mode (Unverified & Verified)',
          tone: 'neutral',
          points: [
            '**1 Credit per Analyze**: Access the **Market Brief** desk across any pair or timeframe.',
            '**Check-In & Tasks Open**: Earn free daily credits (`+3/day`) and complete tasks without waiting for verification.',
            '**Focused Public View**: Clean chart + Market Brief desk only (no Pools, Overlays, or Blackmoney Opportunities).',
          ],
        },
        right: {
          title: 'Advance Mode (Full Access)',
          tone: 'gold',
          points: [
            '**Unlimited · No Credits Required**: Run Analyze and Re-Analyze anytime across every pair and timeframe.',
            '**Full Pools, Overlays & Trade Desk**: Unlocks chart overlays, volume pools, action levels, and Position Calculator.',
            '**Blackmoney Opportunities & Toggle**: Automated 15M opportunity feed plus instant switching between Public and Advance views.',
          ],
        },
      },
      {
        type: 'callout',
        title: 'How to Activate Advance Mode',
        tone: 'gold',
        body: 'Open the **Advance** page from the top bar, request a single-use **Advance Access Code** from the official desk, and submit the code to unlock full unlimited Advance access immediately.',
      },
    ],
    keyTakeaway: '',
  },
];
