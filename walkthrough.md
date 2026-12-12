# Security Summary

Full codebase review and hardening across server proxy routes, authentication & admin two-factor endpoints, live market data handling, and client state synchronization.

## Issues Resolved

| Severity | Area | Summary of Issue | Fix Implemented |
| :--- | :--- | :--- | :--- |
| High | Auth & Rate Limiting (`server.ts`, `serverAuth.ts`) | Proxy deployments placed all clients behind the reverse proxy IP, causing all users to share one authentication rate-limit bucket and omitting throttling on sensitive admin endpoints (`generate`, `recovery/regenerate`, `reset`). | Enabled `app.set('trust proxy', 1)` in Express and added explicit per-IP `checkAuthRateLimit` enforcement to access-code generation, recovery-code regeneration, and 2FA reset endpoints. |
| Medium | Admin 2FA Setup & Verification (`serverAuth.ts`, `SecretAdminPanel.tsx`) | Re-opening the Admin Panel during 2FA setup unconditionally rotated `pendingSecretBase32`, invalidating QR codes already scanned in an authenticator app; reusing a TOTP code within 30s produced an inaccurate "Invalid code" error. | Preserved the existing `pendingSecretBase32` unless `{ regenerate: true }` is explicitly passed, and distinguished `REUSED` TOTP steps from `INVALID` codes with clear feedback. |
| Medium | Admin User & Identifier Handling (`serverAuth.ts`) | Admin parameter routes (`:codeId`, `:userId`) lacked identifier format checks, deleted users left orphaned `.data/user-history/<userId>.json` files on disk, and 10-digit/prefixed phone variations (`+03...`, `3...`) could normalize inconsistently. | Enforced `SAFE_USER_ID_REGEX` validation on admin code and user routes, removed orphaned user history files upon account deletion, and unified `normalizePhone` formats. |
| Medium | Session Expiry & Error Handling (`App.tsx`, `SecretAdminPanel.tsx`, `AuthService.ts`, `PoolScannerService.ts`, `UserHistoryService.ts`) | Expired sessions (`401` after server restarts or TTL expiration) left the client half-authenticated and allowed malformed HTML proxy responses to raise JSON parse errors; malformed API JSON bodies returned HTML stack pages. | Propagated HTTP status via `AuthRequestError`, added safe HTML-vs-JSON response parsing, added global JSON error-handling middleware on `/api`, and cleared stale client sessions via `handleSessionExpired`. |
| Low | Market Scanner & Client State Races (`server.ts`, `MarketDataService.ts`, `LiveWebSocketService.ts`, `App.tsx`, `index.html`) | `/favicon.ico` and unlisted symbol searches emitted 404 responses; 15M scanner cached empty (`0` scanned) snapshots during Binance rate limits; Coinbase pagination did not check `candles.length > 0` after filtering; "Count Live" could race across symbol switches. | Added an inline SVG favicon, Kraken fallback plus `optional=1` lookup support, Coinbase fallback for the 15M scanner with `503` on zero successful scans, non-empty post-filter guards, finite/positive WS candle validation, and `activeRunIdRef` / `mainChannelId` scope checks. |

## Safeguards Verified

- Scrypt-salted hashing with `crypto.timingSafeEqual` for passwords, single-use access codes, and backup recovery codes, plus HMAC-SHA256 signed `USER` and `ADMIN_2FA` tokens with strict scope separation.
- TOTP replay protection across 30-second windows, bounded `usedTotpSteps`, and server-side validation on all user analysis history records (`sanitizeHistoryRecord`, path containment via `SAFE_USER_ID_REGEX`).
- Hardcoded identity boundary restricting all Admin Panel APIs exclusively to `Bilawal` (`+923166695606`) with TOTP/recovery 2FA verification.

---

## PoC Verification

### 1. Reverse-Proxy IP Isolation & Admin Endpoint Rate Limiting
- **Pre-fix**: `req.ip` resolved to the reverse proxy address without `trust proxy`, pooling all clients into one `authAttempts` counter, while `/api/admin/access-codes/generate`, `/api/admin/2fa/recovery/regenerate`, and `/api/admin/2fa/reset` lacked rate-limit checks.
- **Verification**: Confirmed `app.set('trust proxy', 1)` in `/server.ts` and verified `checkAuthRateLimit` enforcement on all three admin routes in `/serverAuth.ts`.

### 2. Admin 2FA Setup Stability & TOTP Replay Clarity
- **Pre-fix**: Closing and re-opening the Admin Panel mid-enrollment replaced `pendingSecretBase32`, causing valid scanned codes to fail confirmation; submitting the same 6-digit TOTP code twice within 30s gave a generic invalid code error.
- **Verification**: Exercised `normalizePhone`, `verifyTotpDetailed`, and admin setup preservation in server verification checks to confirm `pendingSecretBase32` remains stable across status restarts and replay attempts report the specific 30-second wait message.

### 3. Deleted User Cleanup & Parameter Validation
- **Pre-fix**: Deleting a non-admin account via `DELETE /api/admin/users/:userId` removed the account from `auth-store.json` without deleting `.data/user-history/<userId>.json`, and admin route params were unchecked before array scans.
- **Verification**: Confirmed `SAFE_USER_ID_REGEX` rejects malformed `:codeId` and `:userId` inputs with HTTP `400`, and verified user deletion cleans up the user's JSON history file if present.

### 4. Zero-Error API Fallbacks & Malformed Payload Handling
- **Pre-fix**: Malformed JSON request bodies or invalid symbol lookups emitted HTML error responses or HTTP `404` logs in the browser, and rate-limited 15M scans cached empty payloads for 60s.
- **Verification**: Verified global Express error middleware returns JSON `{ error }` for malformed JSON (`400`), `index.html` resolves favicon via inline SVG data URI without `/favicon.ico` 404s, `/api/market/symbol/lookup` handles Kraken fallback and `optional=1` cleanly, and empty 15M scans return `503` without poisoning the 60s cache.
