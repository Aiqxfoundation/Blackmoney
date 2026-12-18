import type { GuideDiagramId } from './types';

function renderSvgBody(id: GuideDiagramId) {
  switch (id) {
    case 'platform-overview':
      return (
        <svg
          viewBox="0 0 560 200"
          className="w-full h-auto rounded-lg block"
          role="img"
          aria-label="Four-step beginner workflow: Select Market, Pick Timeframe, Run Analyze, and Check Risk Plan"
        >
          <rect width="560" height="200" rx="10" fill="#0B0E11" />
          <text
            x="20"
            y="26"
            fill="#848E9C"
            fontFamily="Inter, sans-serif"
            fontSize="10"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            PLATFORM WORKFLOW · FOUR SIMPLE STEPS
          </text>

          {/* Step 1 */}
          <rect x="20" y="42" width="122" height="106" rx="8" fill="#14181F" stroke="#2B3139" />
          <circle cx="38" cy="60" r="10" fill="#F0B90B" fillOpacity="0.16" stroke="#F0B90B" strokeWidth="1.2" />
          <text x="38" y="63.5" textAnchor="middle" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">1</text>
          <text x="28" y="88" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="11.5" fontWeight="700">Select Pair</text>
          <text x="28" y="106" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">Open Markets to</text>
          <text x="28" y="119" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">pick any USDT coin</text>
          <text x="28" y="132" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">or pin favorites.</text>

          <path d="M 146 95 L 154 95" stroke="#F0B90B" strokeWidth="1.5" />

          {/* Step 2 */}
          <rect x="156" y="42" width="122" height="106" rx="8" fill="#14181F" stroke="#2B3139" />
          <circle cx="174" cy="60" r="10" fill="#F0B90B" fillOpacity="0.16" stroke="#F0B90B" strokeWidth="1.2" />
          <text x="174" y="63.5" textAnchor="middle" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">2</text>
          <text x="164" y="88" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="11.5" fontWeight="700">Timeframe</text>
          <text x="164" y="106" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">Use 1D / 4H / 1H</text>
          <text x="164" y="119" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">for broader view or</text>
          <text x="164" y="132" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">15M / 5M for timing.</text>

          <path d="M 282 95 L 290 95" stroke="#F0B90B" strokeWidth="1.5" />

          {/* Step 3 */}
          <rect x="292" y="42" width="122" height="106" rx="8" fill="#14181F" stroke="#F0B90B" strokeOpacity="0.45" />
          <circle cx="310" cy="60" r="10" fill="#F0B90B" />
          <text x="310" y="63.5" textAnchor="middle" fill="#0B0E11" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">3</text>
          <text x="300" y="88" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="11.5" fontWeight="700">Run Analyze</text>
          <text x="300" y="106" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">Tap Analyze once</text>
          <text x="300" y="119" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">to lock Verdict,</text>
          <text x="300" y="132" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">Entry, Stop &amp; Target.</text>

          <path d="M 418 95 L 426 95" stroke="#0ECB81" strokeWidth="1.5" />

          {/* Step 4 */}
          <rect x="428" y="42" width="112" height="106" rx="8" fill="#14181F" stroke="#0ECB81" strokeOpacity="0.4" />
          <circle cx="446" cy="60" r="10" fill="#0ECB81" fillOpacity="0.16" stroke="#0ECB81" strokeWidth="1.2" />
          <text x="446" y="63.5" textAnchor="middle" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">4</text>
          <text x="436" y="88" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="11.5" fontWeight="700">Plan &amp; Size</text>
          <text x="436" y="106" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">Check Decision</text>
          <text x="436" y="119" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">status and size</text>
          <text x="436" y="132" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">in Calculator.</text>

          {/* Bottom note */}
          <rect x="20" y="160" width="520" height="26" rx="6" fill="#14181F" stroke="#232830" />
          <text x="32" y="177" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            Tip: Panning or zooming the chart never resets your locked setup until you click Re-Analyze.
          </text>
        </svg>
      );

    case 'decision-risk':
      return (
        <svg
          viewBox="0 0 560 220"
          className="w-full h-auto rounded-lg block"
          role="img"
          aria-label="Decision Status Meanings and Safe Risk Level Ordering"
        >
          <rect width="560" height="220" rx="10" fill="#0B0E11" />

          {/* Top 3 Decision Cards */}
          <rect x="20" y="16" width="166" height="84" rx="8" fill="#14181F" stroke="#0ECB81" strokeOpacity="0.4" />
          <text x="32" y="36" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="10.5" fontWeight="700">
            LONG / SHORT
          </text>
          <text x="32" y="54" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="600">
            Confirmed Direction
          </text>
          <text x="32" y="70" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Setup conditions align.
          </text>
          <text x="32" y="83" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Use Entry, Stop &amp; Target.
          </text>

          <rect x="197" y="16" width="166" height="84" rx="8" fill="#14181F" stroke="#F0B90B" strokeOpacity="0.4" />
          <text x="209" y="36" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="10.5" fontWeight="700">
            WATCH STATES
          </text>
          <text x="209" y="54" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="600">
            Patience Required
          </text>
          <text x="209" y="70" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Wait for confirmation
          </text>
          <text x="209" y="83" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            before placing any trade.
          </text>

          <rect x="374" y="16" width="166" height="84" rx="8" fill="#14181F" stroke="#F6465D" strokeOpacity="0.4" />
          <text x="386" y="36" fill="#F6465D" fontFamily="Inter, sans-serif" fontSize="10.5" fontWeight="700">
            AVOID / MISSED
          </text>
          <text x="386" y="54" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="600">
            Protect Capital
          </text>
          <text x="386" y="70" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Stand aside. Wait for
          </text>
          <text x="386" y="83" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            a cleaner fresh setup.
          </text>

          {/* Bottom Safe Risk Bar */}
          <rect x="20" y="114" width="520" height="90" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="34" y="135" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">
            CALCULATOR SAFETY GUARDRAIL (LONG EXAMPLE — REVERSE FOR SHORT)
          </text>
          <line x1="56" y1="158" x2="504" y2="158" stroke="#2B3139" strokeWidth="3.5" strokeLinecap="round" />

          <circle cx="88" cy="158" r="6" fill="#F6465D" />
          <circle cx="212" cy="158" r="6" fill="#F7931A" />
          <circle cx="348" cy="158" r="6" fill="#EAECEF" />
          <circle cx="472" cy="158" r="6" fill="#0ECB81" />

          <text x="88" y="178" textAnchor="middle" fill="#F6465D" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="700">
            LIQUIDATION
          </text>
          <text x="88" y="191" textAnchor="middle" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="8.5">
            Outside Stop-Loss
          </text>

          <text x="212" y="178" textAnchor="middle" fill="#F7931A" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="700">
            STOP-LOSS
          </text>
          <text x="212" y="191" textAnchor="middle" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="8.5">
            Defined Max Loss
          </text>

          <text x="348" y="178" textAnchor="middle" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="700">
            ENTRY
          </text>
          <text x="348" y="191" textAnchor="middle" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="8.5">
            Planned Open
          </text>

          <text x="472" y="178" textAnchor="middle" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="700">
            TARGET
          </text>
          <text x="472" y="191" textAnchor="middle" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="8.5">
            Profit Objective
          </text>
        </svg>
      );

    case 'verification-flow':
      return (
        <svg
          viewBox="0 0 560 190"
          className="w-full h-auto rounded-lg block"
          role="img"
          aria-label="Account Ownership Verification Flow and Unlocked Benefits"
        >
          <rect width="560" height="190" rx="10" fill="#0B0E11" />
          <text
            x="20"
            y="26"
            fill="#848E9C"
            fontFamily="Inter, sans-serif"
            fontSize="10"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            ACCOUNT VERIFICATION · TRUST &amp; PROTECTION
          </text>

          {/* Box 1 */}
          <rect x="20" y="42" width="160" height="92" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="32" y="64" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">
            1. REGISTERED PHONE
          </text>
          <text x="32" y="83" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            Open Profile and tap
          </text>
          <text x="32" y="96" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            Verify Account using the
          </text>
          <text x="32" y="109" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            number on your account.
          </text>

          <path d="M 184 88 L 196 88" stroke="#F0B90B" strokeWidth="1.6" />

          {/* Box 2 */}
          <rect x="200" y="42" width="160" height="92" rx="8" fill="#14181F" stroke="#F0B90B" strokeOpacity="0.45" />
          <text x="212" y="64" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">
            2. WHATSAPP REVIEW
          </text>
          <text x="212" y="83" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            Official desk confirms
          </text>
          <text x="212" y="96" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            real ownership and blocks
          </text>
          <text x="212" y="109" fill="#B7BDC6" fontFamily="Inter, sans-serif" fontSize="9.5">
            duplicate or spam signups.
          </text>

          <path d="M 364 88 L 376 88" stroke="#0ECB81" strokeWidth="1.6" />

          {/* Box 3 */}
          <rect x="380" y="42" width="160" height="92" rx="8" fill="#14181F" stroke="#0ECB81" strokeOpacity="0.45" />
          <text x="392" y="64" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">
            3. VERIFIED STATUS
          </text>
          <text x="392" y="83" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            Confirms real member
          </text>
          <text x="392" y="96" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            identity &amp; unlocks
          </text>
          <text x="392" y="109" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            referral bonus rewards.
          </text>

          <rect x="20" y="146" width="520" height="28" rx="6" fill="#14181F" stroke="#232830" />
          <text x="32" y="164" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="600">
            Note: Check-In &amp; Public Brief stay open anytime. Advance Mode unlocks full access.
          </text>
        </svg>
      );

    case 'rewards-vault':
      return (
        <svg
          viewBox="0 0 560 206"
          className="w-full h-auto rounded-lg block"
          role="img"
          aria-label="Locked Rewards System: Credits, Verified Gems, and Advance Diamonds Vault"
        >
          <rect width="560" height="206" rx="10" fill="#0B0E11" />
          <text
            x="20"
            y="26"
            fill="#848E9C"
            fontFamily="Inter, sans-serif"
            fontSize="10"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            STRICT HARDCODED REWARDS &amp; AIRDROP VAULT
          </text>

          {/* Credits */}
          <rect x="20" y="42" width="166" height="96" rx="8" fill="#14181F" stroke="#F0B90B" strokeOpacity="0.45" />
          <text x="32" y="64" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="700">
            +2 Credits
          </text>
          <text x="32" y="81" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="600">
            Per Verified Referral
          </text>
          <text x="32" y="100" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Credited only once the
          </text>
          <text x="32" y="113" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            invited member passes
          </text>
          <text x="32" y="126" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Account Verification.
          </text>

          {/* Gems */}
          <rect x="197" y="42" width="166" height="96" rx="8" fill="#14181F" stroke="#0ECB81" strokeOpacity="0.45" />
          <text x="209" y="64" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="700">
            +1 Gem
          </text>
          <text x="209" y="81" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="600">
            Per Verified Referral
          </text>
          <text x="209" y="100" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Stored in your Vault when
          </text>
          <text x="209" y="113" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            your invited member is
          </text>
          <text x="209" y="126" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            approved and verified.
          </text>

          {/* Diamonds */}
          <rect x="374" y="42" width="166" height="96" rx="8" fill="#14181F" stroke="#38BDF8" strokeOpacity="0.45" />
          <text x="386" y="64" fill="#38BDF8" fontFamily="Inter, sans-serif" fontSize="14" fontWeight="700">
            +5 Diamonds
          </text>
          <text x="386" y="81" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="600">
            Per Advance Referral
          </text>
          <text x="386" y="100" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Earned strictly when a
          </text>
          <text x="386" y="113" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            referred member activates
          </text>
          <text x="386" y="126" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Unlimited Advance Mode.
          </text>

          <rect x="20" y="150" width="520" height="40" rx="7" fill="#14181F" stroke="#2B3139" />
          <text x="34" y="168" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="10" fontWeight="700">
            Vault Purpose: Future Airdrop &amp; Rewards
          </text>
          <text x="34" y="182" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9">
            Every Gem &amp; Diamond is saved in your Profile ledger for upcoming Airdrop allocations.
          </text>
        </svg>
      );

    case 'advance-benefits':
      return (
        <svg
          viewBox="0 0 560 198"
          className="w-full h-auto rounded-lg block"
          role="img"
          aria-label="Public Credits Mode vs Advance Mode Comparison"
        >
          <rect width="560" height="198" rx="10" fill="#0B0E11" />
          <text
            x="20"
            y="26"
            fill="#848E9C"
            fontFamily="Inter, sans-serif"
            fontSize="10"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            CREDIT OVERVIEW VS ADVANCE
          </text>

          {/* Credit Users */}
          <rect x="20" y="42" width="250" height="138" rx="8" fill="#14181F" stroke="#2B3139" />
          <text x="34" y="64" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="12" fontWeight="700">
            Verified Credit Users
          </text>
          <text x="34" y="84" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Full Overview Desk (1 Cr / Analyze)
          </text>
          <text x="34" y="102" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Overlays, Momentum &amp; Checklist locked
          </text>
          <text x="34" y="120" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Check-In (+3/day) &amp; Tasks open free
          </text>
          <text x="34" y="138" fill="#848E9C" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Unverified sees Public View only
          </text>
          <text x="34" y="158" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="600">
            Overview access with pro tools locked
          </text>

          {/* Advance */}
          <rect x="290" y="42" width="250" height="138" rx="8" fill="#14181F" stroke="#F0B90B" strokeOpacity="0.55" />
          <text x="304" y="64" fill="#F0B90B" fontFamily="Inter, sans-serif" fontSize="12" fontWeight="700">
            Advance Mode (Unlimited)
          </text>
          <text x="304" y="84" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Unlimited Analysis (No Credits Needed)
          </text>
          <text x="304" y="102" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Full Pools, Overlays &amp; Calculator
          </text>
          <text x="304" y="120" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Blackmoney Opportunities (15M)
          </text>
          <text x="304" y="138" fill="#EAECEF" fontFamily="Inter, sans-serif" fontSize="9.5">
            • Instant Public &amp; Advance switching
          </text>
          <text x="304" y="158" fill="#0ECB81" fontFamily="Inter, sans-serif" fontSize="9.5" fontWeight="600">
            Full terminal access with Access Code
          </text>
        </svg>
      );
  }
}

export function GuideDiagram({ id, caption }: { id: GuideDiagramId; caption?: string }) {
  return (
    <figure className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-2">
      {renderSvgBody(id)}
      {caption && (
        <figcaption className="mt-1.5 px-1.5 pb-0.5 text-[11px] text-[#848E9C] leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
