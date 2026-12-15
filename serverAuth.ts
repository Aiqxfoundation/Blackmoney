import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import type { TrackedAnalysisRecord, TrackedAnalysisStatus } from './src/types/market.ts';

const HARDCODED_ADMIN_USERNAME_LOWER = 'bilawal';
const HARDCODED_ADMIN_PHONE = '+923166695606';
const HARDCODED_ADMIN_DIGITS = '923166695606';

export interface PublicAuthUser {
  id: string;
  username: string;
  phoneMasked: string;
  premiumActive: boolean;
  isAdmin: boolean;
  twoFactorEnabled?: boolean;
}

interface StoredUser {
  id: string;
  username: string;
  usernameLower: string;
  phoneNormalized: string;
  passwordHash: string;
  premiumActive: boolean;
  isAdmin?: boolean;
  createdAt: number;
  activatedAt: number | null;
}

export type AccessCodeStatus = 'UNUSED' | 'REDEEMED' | 'REVOKED';

interface StoredAccessCode {
  id: string;
  codeHash: string;
  maskedCode: string;
  note: string;
  status: AccessCodeStatus;
  createdAt: number;
  redeemedByUserId: string | null;
  redeemedByUsername: string | null;
  redeemedByPhone: string | null;
  redeemedAt: number | null;
  revokedAt: number | null;
}

interface AdminTwoFactorState {
  enabled: boolean;
  secretBase32: string | null;
  pendingSecretBase32: string | null;
  verifiedAt: number | null;
  recoveryCodesHashes: string[];
}

interface AuthStoreData {
  users: StoredUser[];
  accessCodeHash: string | null;
  accessCodes: StoredAccessCode[];
  adminTwoFactor: AdminTwoFactorState;
  sessionSecret?: string | null;
}

interface SessionPayload {
  uid: string;
  exp: number;
  scope?: 'USER' | 'ADMIN_2FA';
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ADMIN_2FA_TTL_MS = 2 * 60 * 60 * 1000;
const USER_SESSION_COOKIE = 'bm_session';
const ADMIN_2FA_COOKIE = 'bm_admin_2fa';
const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;
const SIX_DIGIT_REGEX = /^\d{6}$/;
const PHONE_REGEX = /^\+?[0-9]{7,15}$/;
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// In-memory rate limiter & TOTP replay guard
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const usedTotpSteps = new Map<string, number>();

function checkAuthRateLimit(req: Request, res: Response, maxAttempts = 25): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const existing = authAttempts.get(ip);
  if (!existing || now > existing.resetAt) {
    if (authAttempts.size > 500) authAttempts.clear();
    authAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (existing.count >= maxAttempts) {
    res.status(429).json({
      error: 'Too many authentication attempts. Please wait a few minutes and try again.',
    });
    return false;
  }
  existing.count += 1;
  return true;
}

function normalizePhone(raw: string): string {
  let cleaned = raw.replace(/[\s().-]/g, '').trim();
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }
  if (/^\+03\d{9}$/.test(cleaned)) {
    cleaned = `+92${cleaned.slice(2)}`;
  } else if (/^03\d{9}$/.test(cleaned)) {
    cleaned = `+92${cleaned.slice(1)}`;
  } else if (/^3\d{9}$/.test(cleaned)) {
    cleaned = `+92${cleaned}`;
  } else if (/^92\d{10}$/.test(cleaned)) {
    cleaned = `+${cleaned}`;
  }
  return cleaned;
}

function phoneCanonicalDigits(rawOrNormalized: string): string {
  return normalizePhone(rawOrNormalized).replace(/\D/g, '');
}

function isHardcodedAdminIdentity(username: string, phone: string): boolean {
  return (
    username.trim().toLowerCase() === HARDCODED_ADMIN_USERNAME_LOWER &&
    phoneCanonicalDigits(phone) === HARDCODED_ADMIN_DIGITS
  );
}

function maskPhone(normalizedPhone: string): string {
  const digits = normalizedPhone.replace(/\D/g, '');
  const tail = digits.slice(-4);
  return tail ? `•••• ${tail}` : '••••';
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecretHash(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(secret, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(
  uid: string,
  ttlMs: number,
  scope: 'USER' | 'ADMIN_2FA',
  secret: string
): string {
  const payload: SessionPayload = { uid, exp: Date.now() + ttlMs, scope };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(
  token: string,
  expectedScope: 'USER' | 'ADMIN_2FA',
  secret: string
): SessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    const scope = parsed.scope ?? 'USER';
    if (scope !== expectedScope) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawVal);
    } catch {
      cookies[name] = rawVal;
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfProto = req.headers['x-forwarded-proto'];
  if (typeof xfProto === 'string') {
    return xfProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

function appendSetCookie(res: Response, cookieLine: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieLine);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieLine]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieLine]);
  }
}

function writeAuthCookie(
  req: Request,
  res: Response,
  name: string,
  value: string,
  maxAgeSec: number
): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`,
    'HttpOnly',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  appendSetCookie(res, parts.join('; '));
}

function clearAuthCookie(req: Request, res: Response, name: string): void {
  writeAuthCookie(req, res, name, '', 0);
}

function hasTrustedCookieMutationOrigin(req: Request): boolean {
  if (SAFE_HTTP_METHODS.has(req.method.toUpperCase())) return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const hostHeader =
    (typeof req.headers['x-forwarded-host'] === 'string' && req.headers['x-forwarded-host'].split(',')[0].trim()) ||
    (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  if (!originHeader || !hostHeader) return false;
  try {
    return new URL(originHeader).host.toLowerCase() === hostHeader.toLowerCase();
  } catch {
    return false;
  }
}

function generateReadableAccessCode(): { plaintext: string; masked: string } {
  const bytes = crypto.randomBytes(8);
  let chars = '';
  for (const b of bytes) {
    chars += CODE_ALPHABET[b % CODE_ALPHABET.length];
  }
  const part1 = chars.slice(0, 4);
  const part2 = chars.slice(4, 8);
  return {
    plaintext: `BM-${part1}-${part2}`,
    masked: `BM-${part1}-••••`,
  };
}

function normalizeAccessCodeInput(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

function generateBase32Secret(byteLen = 20): string {
  const bytes = crypto.randomBytes(byteLen);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function decodeBase32(base32: string): Buffer {
  const cleaned = base32.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function computeTotpAtStep(secretBase32: string, step: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

type TotpVerifyStatus = 'VALID' | 'INVALID' | 'REUSED';

function verifyTotpDetailed(
  userId: string,
  secretBase32: string,
  rawCode: string,
  enforceReplayGuard = true
): TotpVerifyStatus {
  const code = rawCode.replace(/\s+/g, '');
  if (!SIX_DIGIT_REGEX.test(code)) return 'INVALID';

  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    const step = currentStep + delta;
    if (step < 0) continue;
    const expected = computeTotpAtStep(secretBase32, step);
    const a = Buffer.from(code, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      if (enforceReplayGuard) {
        const prevStep = usedTotpSteps.get(userId);
        if (prevStep !== undefined && step <= prevStep) {
          return 'REUSED';
        }
        usedTotpSteps.set(userId, step);
      }
      return 'VALID';
    }
  }
  return 'INVALID';
}

function buildOtpAuthUri(secretBase32: string, accountLabel: string): string {
  const issuer = 'BLACKMONEY';
  const label = `${issuer}:${accountLabel}`;
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

function generateRecoveryCodes(count = 6): { plaintext: string[]; hashes: string[] } {
  const plaintext: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let chars = '';
    for (const b of bytes) {
      chars += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
    const code = `BM-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
    plaintext.push(code);
    hashes.push(hashSecret(code));
  }
  return { plaintext, hashes };
}

function toPublicUser(u: StoredUser, twoFactorEnabled = false): PublicAuthUser {
  const admin = isHardcodedAdminIdentity(u.username, u.phoneNormalized);
  return {
    id: u.id,
    username: u.username,
    phoneMasked: maskPhone(u.phoneNormalized),
    premiumActive: admin ? true : u.premiumActive,
    isAdmin: admin,
    ...(admin ? { twoFactorEnabled } : {}),
  };
}

export interface AuthRouteGuards {
  requireAuth: RequestHandler;
  requireAdvanceAuth: RequestHandler;
}

const VALID_HISTORY_STATUSES = new Set<TrackedAnalysisStatus>([
  'TRACKING',
  'TARGET_REACHED',
  'WAITING_REVERSAL',
  'ARCHIVED',
]);
const VALID_TIMEFRAMES = new Set(['1d', '4h', '1h', '15m', '5m', '1m']);
const VALID_MODES = new Set(['LONG_TERM', 'SHORT_TERM']);
const VALID_DIRECTIONS = new Set(['LONG', 'SHORT', 'NONE']);
const VALID_SETUP_TYPES = new Set(['CONTINUATION', 'REVERSAL', 'NONE']);
const VALID_TRENDS = new Set(['BULLISH', 'BEARISH', 'SIDEWAYS']);
const VALID_SIGNAL_STATUSES = new Set(['FORMING', 'CONFIRMED', 'INVALIDATED', 'NO SETUP']);
const VALID_XXX_STATUSES = new Set([
  'NOT_DETECTED',
  'WICK_ONLY_PENETRATION',
  'SUSTAINED_BREAKOUT',
  'XXX_BULLISH_REVERSAL',
  'XXX_BEARISH_REVERSAL',
]);
const SAFE_USER_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;
const SYMBOL_REGEX = /^[A-Z0-9]{2,20}$/;

function finiteOrNull(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return null;
}

function sanitizeHistoryRecord(
  raw: unknown,
  existing?: TrackedAnalysisRecord
): TrackedAnalysisRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const symbol = typeof r.symbol === 'string' ? r.symbol.toUpperCase().trim() : '';
  const timeframe = typeof r.timeframe === 'string' ? r.timeframe.trim() : '';
  const mode = typeof r.mode === 'string' ? r.mode.trim() : '';
  const status = typeof r.status === 'string' ? r.status.trim() : '';

  if (!SYMBOL_REGEX.test(symbol)) return null;
  if (!VALID_TIMEFRAMES.has(timeframe)) return null;
  if (!VALID_MODES.has(mode)) return null;
  if (!VALID_HISTORY_STATUSES.has(status as TrackedAnalysisStatus)) return null;

  const setupDirection = VALID_DIRECTIONS.has(String(r.setupDirection))
    ? (r.setupDirection as TrackedAnalysisRecord['setupDirection'])
    : 'NONE';
  const setupType = VALID_SETUP_TYPES.has(String(r.setupType))
    ? (r.setupType as TrackedAnalysisRecord['setupType'])
    : 'NONE';
  const signalStatusAtLock = VALID_SIGNAL_STATUSES.has(String(r.signalStatusAtLock))
    ? (r.signalStatusAtLock as TrackedAnalysisRecord['signalStatusAtLock'])
    : 'NO SETUP';
  const trend = VALID_TRENDS.has(String(r.trend))
    ? (r.trend as TrackedAnalysisRecord['trend'])
    : 'SIDEWAYS';
  const formingTrend = VALID_TRENDS.has(String(r.formingTrend))
    ? (r.formingTrend as TrackedAnalysisRecord['formingTrend'])
    : 'SIDEWAYS';
  const xxxStatus = VALID_XXX_STATUSES.has(String(r.xxxStatus))
    ? (r.xxxStatus as TrackedAnalysisRecord['xxxStatus'])
    : 'NOT_DETECTED';

  const now = Date.now();
  const idRaw = typeof r.id === 'string' ? r.id.trim() : '';
  const id = SAFE_USER_ID_REGEX.test(idRaw) ? idRaw : existing?.id ?? crypto.randomUUID();

  const lockedPrice = finiteOrNull(r.lockedPrice) ?? existing?.lockedPrice ?? 0;
  const poolHealthPct = finiteOrNull(r.poolHealthPct) ?? 0;
  const lockedAt = finiteOrNull(r.lockedAt) ?? existing?.lockedAt ?? now;

  return {
    id,
    symbol,
    timeframe: timeframe as TrackedAnalysisRecord['timeframe'],
    mode: mode as TrackedAnalysisRecord['mode'],
    status: status as TrackedAnalysisStatus,
    setupDirection,
    setupType,
    signalStatusAtLock,
    trend,
    formingTrend,
    mainChannelId:
      typeof r.mainChannelId === 'string' ? r.mainChannelId.slice(0, 80) : null,
    channelPeak: finiteOrNull(r.channelPeak),
    channelBottom: finiteOrNull(r.channelBottom),
    fib2361: finiteOrNull(r.fib2361),
    entryPrice: finiteOrNull(r.entryPrice),
    targetPrice: finiteOrNull(r.targetPrice),
    stopLoss: finiteOrNull(r.stopLoss),
    poolHealthPct: Math.max(0, Math.min(100000, poolHealthPct)),
    poolMeets70Pct: Boolean(r.poolMeets70Pct),
    xxxStatus,
    lockedPrice,
    lockedGainPct: finiteOrNull(r.lockedGainPct),
    peakPriceReached: finiteOrNull(r.peakPriceReached),
    peakGainPct: finiteOrNull(r.peakGainPct),
    hitPrice: finiteOrNull(r.hitPrice),
    targetHitAt: finiteOrNull(r.targetHitAt),
    lockedAt,
    updatedAt: now,
    note: typeof r.note === 'string' ? r.note.trim().slice(0, 160) : undefined,
  };
}

export function registerAuthRoutes(app: Express, rootDir: string): AuthRouteGuards {
  const dataDir = path.resolve(rootDir, '.data');
  const storePath = path.resolve(dataDir, 'auth-store.json');
  const historyDir = path.resolve(dataDir, 'user-history');

  function defaultTwoFactor(): AdminTwoFactorState {
    return {
      enabled: false,
      secretBase32: null,
      pendingSecretBase32: null,
      verifiedAt: null,
      recoveryCodesHashes: [],
    };
  }

  function writeStore(data: AuthStoreData): void {
    fs.mkdirSync(dataDir, { recursive: true });
    const tmpPath = `${storePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, storePath);
  }

  function readStore(): AuthStoreData {
    try {
      if (!fs.existsSync(storePath)) {
        return {
          users: [],
          accessCodeHash: null,
          accessCodes: [],
          adminTwoFactor: defaultTwoFactor(),
        };
      }
      const raw = fs.readFileSync(storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      const users = Array.isArray(parsed.users) ? parsed.users : [];
      const accessCodes = Array.isArray(parsed.accessCodes) ? parsed.accessCodes : [];
      const tf = parsed.adminTwoFactor;
      const adminTwoFactor: AdminTwoFactorState = {
        enabled: Boolean(tf?.enabled && typeof tf?.secretBase32 === 'string' && tf.secretBase32),
        secretBase32: typeof tf?.secretBase32 === 'string' ? tf.secretBase32 : null,
        pendingSecretBase32:
          typeof tf?.pendingSecretBase32 === 'string' ? tf.pendingSecretBase32 : null,
        verifiedAt: typeof tf?.verifiedAt === 'number' ? tf.verifiedAt : null,
        recoveryCodesHashes: Array.isArray(tf?.recoveryCodesHashes)
          ? tf.recoveryCodesHashes.filter((x): x is string => typeof x === 'string')
          : [],
      };

      let mutated = false;
      const normalizedUsers = users.map((u) => {
        const shouldBeAdmin = isHardcodedAdminIdentity(u.username, u.phoneNormalized);
        const nextIsAdmin = shouldBeAdmin;
        const nextPremium = shouldBeAdmin ? true : Boolean(u.premiumActive);
        const nextActivatedAt = shouldBeAdmin ? u.activatedAt ?? Date.now() : u.activatedAt ?? null;
        if (
          u.isAdmin !== nextIsAdmin ||
          u.premiumActive !== nextPremium ||
          u.activatedAt !== nextActivatedAt
        ) {
          mutated = true;
          return {
            ...u,
            isAdmin: nextIsAdmin,
            premiumActive: nextPremium,
            activatedAt: nextActivatedAt,
          };
        }
        return u;
      });

      const store: AuthStoreData = {
        users: normalizedUsers,
        accessCodeHash: typeof parsed.accessCodeHash === 'string' ? parsed.accessCodeHash : null,
        accessCodes,
        adminTwoFactor,
        sessionSecret: typeof parsed.sessionSecret === 'string' ? parsed.sessionSecret : null,
      };

      if (mutated) {
        writeStore(store);
      }

      return store;
    } catch {
      return {
        users: [],
        accessCodeHash: null,
        accessCodes: [],
        adminTwoFactor: defaultTwoFactor(),
        sessionSecret: null,
      };
    }
  }

  function getSessionSecret(store: AuthStoreData): string {
    const envSecret = process.env.SESSION_SECRET?.trim();
    if (envSecret) return envSecret;
    if (process.env.DATABASE_URL) {
      return crypto
        .createHmac('sha256', process.env.DATABASE_URL)
        .update('BLACKMONEY_SESSION_SECRET_V1')
        .digest('hex');
    }
    if (store.sessionSecret && /^[a-f0-9]{64}$/i.test(store.sessionSecret)) {
      return store.sessionSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    store.sessionSecret = generated;
    writeStore(store);
    return generated;
  }

  function getEnvAccessCode(): string {
    return (process.env.ADVANCE_ACCESS_CODE || '').trim();
  }

  function getAccessCodeStatus(store: AuthStoreData) {
    const envCode = getEnvAccessCode();
    const hasUnusedGenerated = store.accessCodes.some((c) => c.status === 'UNUSED');
    const hasConfigured =
      envCode.length > 0 || Boolean(store.accessCodeHash) || hasUnusedGenerated;
    return {
      accessCodeConfigured: hasConfigured,
      canSetupInitialCode: false,
    };
  }

  function extractBearerUser(req: Request, store: AuthStoreData): { user: StoredUser; token: string } | null {
    const secret = getSessionSecret(store);
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const payload = verifyToken(token, 'USER', secret);
        if (payload) {
          const user = store.users.find((u) => u.id === payload.uid) ?? null;
          if (user) return { user, token };
        }
      }
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[USER_SESSION_COOKIE];
    if (!cookieToken || !hasTrustedCookieMutationOrigin(req)) return null;
    const payload = verifyToken(cookieToken, 'USER', secret);
    if (!payload) return null;
    const user = store.users.find((u) => u.id === payload.uid) ?? null;
    return user ? { user, token: cookieToken } : null;
  }

  function extractValidAdminToken(req: Request, uid: string, store: AuthStoreData): string | null {
    const secret = getSessionSecret(store);
    const rawHeader = req.headers['x-admin-token'];
    const headerToken = typeof rawHeader === 'string' ? rawHeader.trim() : '';
    if (headerToken) {
      const payload = verifyToken(headerToken, 'ADMIN_2FA', secret);
      if (payload && payload.uid === uid) return headerToken;
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[ADMIN_2FA_COOKIE];
    if (!cookieToken || !hasTrustedCookieMutationOrigin(req)) return null;
    const payload = verifyToken(cookieToken, 'ADMIN_2FA', secret);
    return payload && payload.uid === uid ? cookieToken : null;
  }

  function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const store = readStore();
    const resolved = extractBearerUser(req, store);
    if (!resolved) {
      res.status(401).json({ error: 'Authentication required. Please sign in first.' });
      return;
    }
    req.authUser = resolved.user;
    next();
  }

  function requireAdvanceAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const store = readStore();
    const resolved = extractBearerUser(req, store);
    if (!resolved) {
      res.status(401).json({ error: 'Authentication required. Please sign in with Advance access.' });
      return;
    }
    const { user } = resolved;
    const isAdmin = isHardcodedAdminIdentity(user.username, user.phoneNormalized);
    if (!isAdmin && !user.premiumActive) {
      res.status(403).json({
        error: 'Advance access is required to scan Top 20 15M Pool Health opportunities.',
      });
      return;
    }
    req.authUser = user;
    next();
  }

  function resolveUserHistoryPath(userId: string): string | null {
    if (!SAFE_USER_ID_REGEX.test(userId)) return null;
    const resolved = path.resolve(historyDir, `${userId}.json`);
    if (!resolved.startsWith(historyDir + path.sep)) return null;
    return resolved;
  }

  function readUserHistory(userId: string): TrackedAnalysisRecord[] {
    const filePath = resolveUserHistoryPath(userId);
    if (!filePath) return [];
    try {
      if (!fs.existsSync(filePath)) return [];
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item) => sanitizeHistoryRecord(item, item as TrackedAnalysisRecord))
        .filter((x): x is TrackedAnalysisRecord => x !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }

  function writeUserHistory(userId: string, records: TrackedAnalysisRecord[]): void {
    const filePath = resolveUserHistoryPath(userId);
    if (!filePath) throw new Error('Invalid user history storage path.');
    fs.mkdirSync(historyDir, { recursive: true });

    let bounded = [...records].sort((a, b) => b.updatedAt - a.updatedAt);
    if (bounded.length > 250) {
      const nonArchived = bounded.filter((r) => r.status !== 'ARCHIVED');
      const archived = bounded.filter((r) => r.status === 'ARCHIVED');
      const keepArchivedCount = Math.max(0, 250 - nonArchived.length);
      bounded = [...nonArchived, ...archived.slice(0, keepArchivedCount)].sort(
        (a, b) => b.updatedAt - a.updatedAt
      );
    }

    const tmpPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(bounded, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
  }

  function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const store = readStore();
    const resolved = extractBearerUser(req, store);
    if (!resolved) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { user } = resolved;
    if (!isHardcodedAdminIdentity(user.username, user.phoneNormalized)) {
      res.status(403).json({ error: 'Restricted strictly to Bilawal (+923166695606).' });
      return;
    }
    req.authUser = user;
    next();
  }

  function requireAdmin2FA(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const user = req.authUser;
    if (!user || !isHardcodedAdminIdentity(user.username, user.phoneNormalized)) {
      res.status(403).json({ error: 'Restricted strictly to Bilawal (+923166695606).' });
      return;
    }
    const store = readStore();
    if (!store.adminTwoFactor.enabled || !store.adminTwoFactor.secretBase32) {
      res.status(403).json({ error: 'Admin 2FA setup is required before accessing the console.' });
      return;
    }
    if (!extractValidAdminToken(req, user.id, store)) {
      res.status(401).json({ error: 'Admin 2FA verification required or expired.' });
      return;
    }
    next();
  }

  const initialStore = readStore();
  getSessionSecret(initialStore);

  app.get('/api/auth/session', (req, res) => {
    const store = readStore();
    const resolved = extractBearerUser(req, store);
    if (resolved) {
      const secret = getSessionSecret(store);
      const refreshedToken = signToken(resolved.user.id, SESSION_TTL_MS, 'USER', secret);
      writeAuthCookie(req, res, USER_SESSION_COOKIE, refreshedToken, SESSION_TTL_MS / 1000);
      res.json({
        token: refreshedToken,
        user: toPublicUser(resolved.user, store.adminTwoFactor.enabled),
        ...getAccessCodeStatus(store),
      });
      return;
    }
    res.json({
      user: null,
      ...getAccessCodeStatus(store),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!hasTrustedCookieMutationOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    clearAuthCookie(req, res, USER_SESSION_COOKIE);
    clearAuthCookie(req, res, ADMIN_2FA_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/auth/username-available', (req, res) => {
    if (!checkAuthRateLimit(req, res, 60)) return;
    const raw = typeof req.query.username === 'string' ? req.query.username : '';
    if (/\s/.test(raw)) {
      res.json({ valid: false, available: false, reason: 'Spaces are not allowed in username.' });
      return;
    }
    if (!USERNAME_REGEX.test(raw)) {
      res.json({
        valid: false,
        available: false,
        reason: 'Username must be 3–24 characters (letters, numbers, dots, hyphens, underscores).',
      });
      return;
    }
    const store = readStore();
    const taken = store.users.some((u) => u.usernameLower === raw.toLowerCase());
    res.json({ valid: true, available: !taken });
  });

  app.post('/api/auth/signup', (req, res) => {
    if (!checkAuthRateLimit(req, res)) return;
    const body = req.body as {
      username?: unknown;
      phone?: unknown;
      password?: unknown;
    };

    const usernameRaw = typeof body?.username === 'string' ? body.username : '';
    const phoneRaw = typeof body?.phone === 'string' ? body.phone : '';
    const phoneNormalized = normalizePhone(phoneRaw);
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (/\s/.test(usernameRaw)) {
      res.status(400).json({
        error: 'Username cannot contain spaces.',
        field: 'username',
      });
      return;
    }
    const username = usernameRaw;

    if (!USERNAME_REGEX.test(username)) {
      res.status(400).json({
        error:
          'Username must be 3–24 characters using letters, numbers, dots, hyphens, or underscores (no spaces).',
        field: 'username',
      });
      return;
    }
    if (!PHONE_REGEX.test(phoneNormalized)) {
      res.status(400).json({
        error: 'Enter a valid phone number (7–15 digits, optional + prefix).',
      });
      return;
    }
    if (!SIX_DIGIT_REGEX.test(password)) {
      res.status(400).json({
        error: 'Password must be exactly 6 numeric digits.',
      });
      return;
    }

    const store = readStore();
    const usernameLower = username.toLowerCase();
    const incomingDigits = phoneCanonicalDigits(phoneNormalized);

    const usernameExists = store.users.some((u) => u.usernameLower === usernameLower);
    const phoneExists = store.users.some(
      (u) => phoneCanonicalDigits(u.phoneNormalized) === incomingDigits
    );

    if (usernameExists && phoneExists) {
      res.status(409).json({
        error: 'An account with this username and phone number already exists. Please sign in instead.',
        field: 'both',
      });
      return;
    }
    if (usernameExists) {
      res.status(409).json({
        error: 'This username already exists. Please choose another username or sign in.',
        field: 'username',
      });
      return;
    }
    if (phoneExists) {
      res.status(409).json({
        error: 'This phone number is already registered. Duplicate accounts with the same number are not allowed.',
        field: 'phone',
      });
      return;
    }

    // Reserve hardcoded admin identity pair strictly for Bilawal +923166695606
    if (
      (incomingDigits === HARDCODED_ADMIN_DIGITS && usernameLower !== HARDCODED_ADMIN_USERNAME_LOWER) ||
      (usernameLower === HARDCODED_ADMIN_USERNAME_LOWER && incomingDigits !== HARDCODED_ADMIN_DIGITS)
    ) {
      res.status(403).json({
        error: 'This username or phone number is reserved for the primary administrator.',
      });
      return;
    }

    const isAdmin = isHardcodedAdminIdentity(username, phoneNormalized);
    const now = Date.now();

    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      username,
      usernameLower,
      phoneNormalized,
      passwordHash: hashSecret(password),
      premiumActive: isAdmin,
      isAdmin,
      createdAt: now,
      activatedAt: isAdmin ? now : null,
    };

    const secret = getSessionSecret(store);
    store.users.push(newUser);
    writeStore(store);

    const token = signToken(newUser.id, SESSION_TTL_MS, 'USER', secret);
    writeAuthCookie(req, res, USER_SESSION_COOKIE, token, SESSION_TTL_MS / 1000);
    res.status(201).json({
      token,
      user: toPublicUser(newUser, store.adminTwoFactor.enabled),
      ...getAccessCodeStatus(store),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkAuthRateLimit(req, res)) return;
    const body = req.body as {
      identifier?: unknown;
      password?: unknown;
    };

    const identifierRaw = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (!identifierRaw) {
      res.status(400).json({ error: 'Enter your username or phone number.' });
      return;
    }
    if (!SIX_DIGIT_REGEX.test(password)) {
      res.status(400).json({ error: 'Enter your 6-digit password.' });
      return;
    }

    const store = readStore();
    const idLower = identifierRaw.toLowerCase();
    const idDigits = phoneCanonicalDigits(identifierRaw);

    const user = store.users.find(
      (u) =>
        u.usernameLower === idLower ||
        (idDigits.length >= 7 && phoneCanonicalDigits(u.phoneNormalized) === idDigits)
    );

    if (!user || !verifySecretHash(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username/phone or 6-digit password.' });
      return;
    }

    const secret = getSessionSecret(store);
    const token = signToken(user.id, SESSION_TTL_MS, 'USER', secret);
    writeAuthCookie(req, res, USER_SESSION_COOKIE, token, SESSION_TTL_MS / 1000);
    res.json({
      token,
      user: toPublicUser(user, store.adminTwoFactor.enabled),
      ...getAccessCodeStatus(store),
    });
  });

  app.post('/api/auth/activate', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!checkAuthRateLimit(req, res)) return;
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const body = req.body as { accessCode?: unknown };
    const rawCode = typeof body?.accessCode === 'string' ? body.accessCode.trim() : '';
    const normalizedCode = normalizeAccessCodeInput(rawCode);

    if (rawCode.length < 4 || rawCode.length > 64) {
      res.status(400).json({ error: 'Access Code must be between 4 and 64 characters.' });
      return;
    }

    const store = readStore();
    const userIndex = store.users.findIndex((u) => u.id === authUser.id);
    if (userIndex === -1) {
      res.status(401).json({ error: 'Account record not found.' });
      return;
    }

    if (store.users[userIndex].premiumActive) {
      const secret = getSessionSecret(store);
      const token = signToken(authUser.id, SESSION_TTL_MS, 'USER', secret);
      writeAuthCookie(req, res, USER_SESSION_COOKIE, token, SESSION_TTL_MS / 1000);
      res.json({
        token,
        user: toPublicUser(store.users[userIndex], store.adminTwoFactor.enabled),
        ...getAccessCodeStatus(store),
      });
      return;
    }

    const now = Date.now();
    // 1. Check single-use generated Access Codes
    const matchedCodeIndex = store.accessCodes.findIndex(
      (c) =>
        c.status === 'UNUSED' &&
        (verifySecretHash(normalizedCode, c.codeHash) || verifySecretHash(rawCode, c.codeHash))
    );

    if (matchedCodeIndex !== -1) {
      const targetUser = store.users[userIndex];
      store.accessCodes[matchedCodeIndex] = {
        ...store.accessCodes[matchedCodeIndex],
        status: 'REDEEMED',
        redeemedByUserId: targetUser.id,
        redeemedByUsername: targetUser.username,
        redeemedByPhone: targetUser.phoneNormalized,
        redeemedAt: now,
      };
      store.users[userIndex] = {
        ...targetUser,
        premiumActive: true,
        activatedAt: targetUser.activatedAt ?? now,
      };
      const secret = getSessionSecret(store);
      writeStore(store);

      const token = signToken(targetUser.id, SESSION_TTL_MS, 'USER', secret);
      writeAuthCookie(req, res, USER_SESSION_COOKIE, token, SESSION_TTL_MS / 1000);
      res.json({
        token,
        user: toPublicUser(store.users[userIndex], store.adminTwoFactor.enabled),
        ...getAccessCodeStatus(store),
      });
      return;
    }

    // Give accurate error if the submitted code was already redeemed or revoked
    const usedOrRevoked = store.accessCodes.find(
      (c) =>
        c.status !== 'UNUSED' &&
        (verifySecretHash(normalizedCode, c.codeHash) || verifySecretHash(rawCode, c.codeHash))
    );
    if (usedOrRevoked) {
      res.status(usedOrRevoked.status === 'REDEEMED' ? 409 : 403).json({
        error:
          usedOrRevoked.status === 'REDEEMED'
            ? 'This Access Code has already been used by another member.'
            : 'This Access Code has been revoked by the administrator.',
      });
      return;
    }

    // 2. Optional environment fallback if ADVANCE_ACCESS_CODE secret is explicitly set
    const envCode = getEnvAccessCode();
    if (envCode.length > 0 && timingSafeTextEqual(rawCode, envCode)) {
      store.users[userIndex] = {
        ...store.users[userIndex],
        premiumActive: true,
        activatedAt: store.users[userIndex].activatedAt ?? now,
      };
      const secret = getSessionSecret(store);
      writeStore(store);

      const token = signToken(authUser.id, SESSION_TTL_MS, 'USER', secret);
      writeAuthCookie(req, res, USER_SESSION_COOKIE, token, SESSION_TTL_MS / 1000);
      res.json({
        token,
        user: toPublicUser(store.users[userIndex], store.adminTwoFactor.enabled),
        ...getAccessCodeStatus(store),
      });
      return;
    }

    res.status(403).json({
      error: 'Invalid Access Code. Ask the administrator for a single-use Advance Access Code.',
    });
  });

  // =========================================================================
  // Secret Admin Console APIs (Strictly Bilawal +923166695606 + 2FA)
  // =========================================================================

  app.get('/api/admin/status', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    const store = readStore();
    const uid = req.authUser!.id;
    const validAdminToken = store.adminTwoFactor.enabled
      ? extractValidAdminToken(req, uid, store)
      : null;
    res.json({
      twoFactorEnabled: store.adminTwoFactor.enabled,
      adminSessionValid: Boolean(validAdminToken),
      ...(validAdminToken ? { adminToken: validAdminToken } : {}),
    });
  });

  app.post('/api/admin/2fa/setup/start', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    if (!checkAuthRateLimit(req, res, 15)) return;
    const store = readStore();
    if (store.adminTwoFactor.enabled && store.adminTwoFactor.secretBase32) {
      res.status(409).json({
        error: '2FA is already enabled. Verify your authenticator code to unlock.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { regenerate?: unknown };
    const regenerate = body.regenerate === true;

    const existingPending = store.adminTwoFactor.pendingSecretBase32;
    const secretBase32 = !regenerate && existingPending ? existingPending : generateBase32Secret(20);
    if (secretBase32 !== existingPending) {
      store.adminTwoFactor = {
        ...store.adminTwoFactor,
        enabled: false,
        pendingSecretBase32: secretBase32,
      };
      writeStore(store);
    }

    const accountLabel = `${req.authUser!.username} (${HARDCODED_ADMIN_PHONE})`;
    res.json({
      secretBase32,
      otpauthUri: buildOtpAuthUri(secretBase32, accountLabel),
      accountLabel,
    });
  });

  app.post('/api/admin/2fa/setup/confirm', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    if (!checkAuthRateLimit(req, res, 15)) return;
    const body = req.body as { code?: unknown };
    const code = typeof body?.code === 'string' ? body.code.trim() : '';

    const store = readStore();
    if (store.adminTwoFactor.enabled) {
      res.status(409).json({ error: '2FA is already active.' });
      return;
    }
    const pendingSecret = store.adminTwoFactor.pendingSecretBase32;
    if (!pendingSecret) {
      res.status(400).json({ error: '2FA setup was not started. Generate a new setup key first.' });
      return;
    }

    const userId = req.authUser!.id;
    if (verifyTotpDetailed(userId, pendingSecret, code, false) !== 'VALID') {
      res.status(400).json({ error: 'Invalid 6-digit authenticator code. Check your clock and try again.' });
      return;
    }

    const { plaintext, hashes } = generateRecoveryCodes(6);
    store.adminTwoFactor = {
      enabled: true,
      secretBase32: pendingSecret,
      pendingSecretBase32: null,
      verifiedAt: Date.now(),
      recoveryCodesHashes: hashes,
    };
    const secret = getSessionSecret(store);
    writeStore(store);

    const adminToken = signToken(userId, ADMIN_2FA_TTL_MS, 'ADMIN_2FA', secret);
    writeAuthCookie(req, res, ADMIN_2FA_COOKIE, adminToken, ADMIN_2FA_TTL_MS / 1000);
    res.json({
      adminToken,
      recoveryCodes: plaintext,
      twoFactorEnabled: true,
    });
  });

  app.post('/api/admin/2fa/verify', requireAdminAuth, (req: AuthenticatedRequest, res) => {
    if (!checkAuthRateLimit(req, res, 15)) return;
    const body = req.body as { code?: unknown };
    const rawCode = typeof body?.code === 'string' ? body.code.trim() : '';

    const store = readStore();
    if (!store.adminTwoFactor.enabled || !store.adminTwoFactor.secretBase32) {
      res.status(400).json({ error: '2FA has not been set up yet.' });
      return;
    }

    const userId = req.authUser!.id;
    const cleanedTotp = rawCode.replace(/\s+/g, '');
    let verified = false;
    let totpStatus: TotpVerifyStatus = 'INVALID';
    let usedRecoveryCode = false;

    if (SIX_DIGIT_REGEX.test(cleanedTotp)) {
      totpStatus = verifyTotpDetailed(userId, store.adminTwoFactor.secretBase32, cleanedTotp, true);
      verified = totpStatus === 'VALID';
    } else if (rawCode.length >= 8) {
      const normalizedRecovery = rawCode.toUpperCase();
      const matchIdx = store.adminTwoFactor.recoveryCodesHashes.findIndex((h) =>
        verifySecretHash(normalizedRecovery, h)
      );
      if (matchIdx !== -1) {
        store.adminTwoFactor.recoveryCodesHashes.splice(matchIdx, 1);
        writeStore(store);
        verified = true;
        usedRecoveryCode = true;
      }
    }

    if (!verified) {
      res.status(401).json({
        error:
          totpStatus === 'REUSED'
            ? 'This 6-digit code was already used. Wait for the next 30-second code in your authenticator app.'
            : 'Invalid 2FA authenticator or recovery code.',
      });
      return;
    }

    const secret = getSessionSecret(store);
    const adminToken = signToken(userId, ADMIN_2FA_TTL_MS, 'ADMIN_2FA', secret);
    writeAuthCookie(req, res, ADMIN_2FA_COOKIE, adminToken, ADMIN_2FA_TTL_MS / 1000);
    res.json({
      adminToken,
      usedRecoveryCode,
      remainingRecoveryCodes: store.adminTwoFactor.recoveryCodesHashes.length,
    });
  });

  app.post('/api/admin/2fa/lock', requireAdminAuth, (req, res) => {
    clearAuthCookie(req, res, ADMIN_2FA_COOKIE);
    res.json({ locked: true });
  });

  app.get('/api/admin/overview', requireAdminAuth, requireAdmin2FA, (_req, res) => {
    const store = readStore();
    const users = [...store.users]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((u) => {
        const isAdmin = isHardcodedAdminIdentity(u.username, u.phoneNormalized);
        return {
          id: u.id,
          username: u.username,
          phone: u.phoneNormalized,
          phoneMasked: maskPhone(u.phoneNormalized),
          premiumActive: isAdmin ? true : u.premiumActive,
          isAdmin,
          createdAt: u.createdAt,
          activatedAt: u.activatedAt,
        };
      });

    const accessCodes = [...store.accessCodes]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => ({
        id: c.id,
        maskedCode: c.maskedCode,
        note: c.note,
        status: c.status,
        createdAt: c.createdAt,
        redeemedByUsername: c.redeemedByUsername,
        redeemedByPhone: c.redeemedByPhone,
        redeemedAt: c.redeemedAt,
        revokedAt: c.revokedAt,
      }));

    res.json({
      stats: {
        totalUsers: users.length,
        premiumUsers: users.filter((u) => u.premiumActive).length,
        pendingUsers: users.filter((u) => !u.premiumActive).length,
        unusedCodes: accessCodes.filter((c) => c.status === 'UNUSED').length,
        redeemedCodes: accessCodes.filter((c) => c.status === 'REDEEMED').length,
        revokedCodes: accessCodes.filter((c) => c.status === 'REVOKED').length,
        adminUsername: 'Bilawal',
        adminPhone: HARDCODED_ADMIN_PHONE,
        remainingRecoveryCodes: store.adminTwoFactor.recoveryCodesHashes.length,
      },
      accessCodeConfig: {
        envOverrideActive: getEnvAccessCode().length > 0,
      },
      users,
      accessCodes,
    });
  });

  app.post('/api/admin/access-codes/generate', requireAdminAuth, requireAdmin2FA, (req, res) => {
    if (!checkAuthRateLimit(req, res, 30)) return;
    const body = req.body as { count?: unknown; note?: unknown };
    const rawCount = typeof body?.count === 'number' ? Math.floor(body.count) : 1;
    const count = Math.min(Math.max(rawCount, 1), 10);
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 60) : '';

    const store = readStore();
    const now = Date.now();
    const generated: Array<{
      id: string;
      plaintextCode: string;
      maskedCode: string;
      note: string;
      createdAt: number;
    }> = [];

    for (let i = 0; i < count; i++) {
      const { plaintext, masked } = generateReadableAccessCode();
      const id = crypto.randomUUID();
      store.accessCodes.push({
        id,
        codeHash: hashSecret(plaintext),
        maskedCode: masked,
        note,
        status: 'UNUSED',
        createdAt: now + i,
        redeemedByUserId: null,
        redeemedByUsername: null,
        redeemedByPhone: null,
        redeemedAt: null,
        revokedAt: null,
      });
      generated.push({
        id,
        plaintextCode: plaintext,
        maskedCode: masked,
        note,
        createdAt: now + i,
      });
    }

    writeStore(store);
    res.status(201).json({ generated });
  });

  app.post(
    '/api/admin/access-codes/:codeId/revoke',
    requireAdminAuth,
    requireAdmin2FA,
    (req, res) => {
      const { codeId } = req.params;
      if (!SAFE_USER_ID_REGEX.test(codeId)) {
        res.status(400).json({ error: 'Invalid Access Code identifier.' });
        return;
      }
      const store = readStore();
      const idx = store.accessCodes.findIndex((c) => c.id === codeId);
      if (idx === -1) {
        res.status(404).json({ error: 'Access Code not found.' });
        return;
      }
      if (store.accessCodes[idx].status !== 'UNUSED') {
        res.status(400).json({ error: 'Only unused Access Codes can be revoked.' });
        return;
      }

      const now = Date.now();
      store.accessCodes[idx] = {
        ...store.accessCodes[idx],
        status: 'REVOKED',
        revokedAt: now,
      };
      writeStore(store);

      const updated = store.accessCodes[idx];
      res.json({
        code: {
          id: updated.id,
          maskedCode: updated.maskedCode,
          note: updated.note,
          status: updated.status,
          createdAt: updated.createdAt,
          redeemedByUsername: updated.redeemedByUsername,
          redeemedByPhone: updated.redeemedByPhone,
          redeemedAt: updated.redeemedAt,
          revokedAt: updated.revokedAt,
        },
      });
    }
  );

  app.post('/api/admin/users/:userId/access', requireAdminAuth, requireAdmin2FA, (req, res) => {
    const { userId } = req.params;
    if (!SAFE_USER_ID_REGEX.test(userId)) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }
    const body = req.body as { premiumActive?: unknown };
    if (typeof body?.premiumActive !== 'boolean') {
      res.status(400).json({ error: 'Specify premiumActive boolean.' });
      return;
    }

    const store = readStore();
    const idx = store.users.findIndex((u) => u.id === userId);
    if (idx === -1) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if (isHardcodedAdminIdentity(store.users[idx].username, store.users[idx].phoneNormalized)) {
      res.status(400).json({ error: 'Primary administrator access cannot be revoked.' });
      return;
    }

    const nextPremium = body.premiumActive;
    store.users[idx] = {
      ...store.users[idx],
      premiumActive: nextPremium,
      activatedAt: nextPremium ? store.users[idx].activatedAt ?? Date.now() : null,
    };
    writeStore(store);

    const updated = store.users[idx];
    res.json({
      user: {
        id: updated.id,
        username: updated.username,
        phone: updated.phoneNormalized,
        phoneMasked: maskPhone(updated.phoneNormalized),
        premiumActive: updated.premiumActive,
        isAdmin: false,
        createdAt: updated.createdAt,
        activatedAt: updated.activatedAt,
      },
    });
  });

  app.delete('/api/admin/users/:userId', requireAdminAuth, requireAdmin2FA, (req, res) => {
    const { userId } = req.params;
    if (!SAFE_USER_ID_REGEX.test(userId)) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }
    const store = readStore();
    const target = store.users.find((u) => u.id === userId);
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if (isHardcodedAdminIdentity(target.username, target.phoneNormalized)) {
      res.status(400).json({ error: 'The hardcoded Bilawal admin account cannot be deleted.' });
      return;
    }

    store.users = store.users.filter((u) => u.id !== userId);
    writeStore(store);

    const historyFile = resolveUserHistoryPath(userId);
    if (historyFile && fs.existsSync(historyFile)) {
      try {
        fs.unlinkSync(historyFile);
      } catch {
        // Ignore history cleanup errors
      }
    }

    res.json({ deletedId: userId });
  });

  app.post(
    '/api/admin/2fa/recovery/regenerate',
    requireAdminAuth,
    requireAdmin2FA,
    (req: AuthenticatedRequest, res) => {
      if (!checkAuthRateLimit(req, res, 15)) return;
      const body = req.body as { code?: unknown };
      const code = typeof body?.code === 'string' ? body.code.trim() : '';
      const store = readStore();

      if (!store.adminTwoFactor.enabled || !store.adminTwoFactor.secretBase32) {
        res.status(400).json({ error: '2FA is not enabled.' });
        return;
      }
      const status = verifyTotpDetailed(req.authUser!.id, store.adminTwoFactor.secretBase32, code, true);
      if (status !== 'VALID') {
        res.status(401).json({
          error:
            status === 'REUSED'
              ? 'This 6-digit code was already used. Wait for the next 30-second code in your authenticator app.'
              : 'Enter a valid current 6-digit authenticator code.',
        });
        return;
      }

      const { plaintext, hashes } = generateRecoveryCodes(6);
      store.adminTwoFactor.recoveryCodesHashes = hashes;
      writeStore(store);
      res.json({ recoveryCodes: plaintext });
    }
  );

  app.post('/api/admin/2fa/reset', requireAdminAuth, requireAdmin2FA, (req: AuthenticatedRequest, res) => {
    if (!checkAuthRateLimit(req, res, 10)) return;
    const body = req.body as { code?: unknown };
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const store = readStore();

    if (!store.adminTwoFactor.enabled || !store.adminTwoFactor.secretBase32) {
      res.status(400).json({ error: '2FA is not enabled.' });
      return;
    }
    const status = verifyTotpDetailed(req.authUser!.id, store.adminTwoFactor.secretBase32, code, true);
    if (status !== 'VALID') {
      res.status(401).json({
        error:
          status === 'REUSED'
            ? 'This 6-digit code was already used. Wait for the next 30-second code in your authenticator app.'
            : 'Enter your current 6-digit authenticator code to reset 2FA.',
      });
      return;
    }

    const pendingSecret = generateBase32Secret(20);
    store.adminTwoFactor = {
      enabled: false,
      secretBase32: null,
      pendingSecretBase32: pendingSecret,
      verifiedAt: null,
      recoveryCodesHashes: [],
    };
    writeStore(store);
    clearAuthCookie(req, res, ADMIN_2FA_COOKIE);

    const accountLabel = `${req.authUser!.username} (${HARDCODED_ADMIN_PHONE})`;
    res.json({
      reset: true,
      secretBase32: pendingSecret,
      otpauthUri: buildOtpAuthUri(pendingSecret, accountLabel),
      accountLabel,
    });
  });

  // =========================================================================
  // Per-User Analysis History & Target-Lock Persistence APIs
  // =========================================================================

  app.get('/api/user/history', requireAuth, (req: AuthenticatedRequest, res) => {
    const records = readUserHistory(req.authUser!.id);
    res.json({ records });
  });

  app.post('/api/user/history/upsert', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const records = readUserHistory(userId);
    const body = req.body as { record?: unknown; archivePreviousForPair?: unknown };

    const incomingRaw = (body?.record ?? req.body) as Record<string, unknown>;
    const existingIdx =
      typeof incomingRaw?.id === 'string'
        ? records.findIndex((r) => r.id === incomingRaw.id)
        : -1;
    const existing = existingIdx >= 0 ? records[existingIdx] : undefined;

    const clean = sanitizeHistoryRecord(incomingRaw, existing);
    if (!clean) {
      res.status(400).json({ error: 'Invalid analysis history record payload.' });
      return;
    }

    let updatedRecords = [...records];

    // Ensure at most one active/locked record per (symbol, timeframe) when starting/updating active tracking
    if (clean.status !== 'ARCHIVED' && body?.archivePreviousForPair !== false) {
      const now = Date.now();
      updatedRecords = updatedRecords.map((item) => {
        if (
          item.id !== clean.id &&
          item.symbol === clean.symbol &&
          item.timeframe === clean.timeframe &&
          item.status !== 'ARCHIVED'
        ) {
          return {
            ...item,
            status: 'ARCHIVED',
            updatedAt: now,
          };
        }
        return item;
      });
    }

    if (existingIdx >= 0) {
      const idx = updatedRecords.findIndex((r) => r.id === clean.id);
      if (idx >= 0) updatedRecords[idx] = clean;
      else updatedRecords.unshift(clean);
    } else {
      updatedRecords.unshift(clean);
    }

    writeUserHistory(userId, updatedRecords);
    res.json({
      record: clean,
      records: readUserHistory(userId),
    });
  });

  app.post('/api/user/history/:recordId/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { recordId } = req.params;
    if (!SAFE_USER_ID_REGEX.test(recordId)) {
      res.status(400).json({ error: 'Invalid record identifier.' });
      return;
    }

    const body = req.body as {
      status?: unknown;
      hitPrice?: unknown;
      targetHitAt?: unknown;
      peakPriceReached?: unknown;
      peakGainPct?: unknown;
      lockedGainPct?: unknown;
      note?: unknown;
    };

    const nextStatus = typeof body?.status === 'string' ? body.status.trim() : '';
    if (!VALID_HISTORY_STATUSES.has(nextStatus as TrackedAnalysisStatus)) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }

    const records = readUserHistory(userId);
    const idx = records.findIndex((r) => r.id === recordId);
    if (idx === -1) {
      res.status(404).json({ error: 'Analysis history entry not found.' });
      return;
    }

    const prev = records[idx];
    const now = Date.now();
    const updated: TrackedAnalysisRecord = {
      ...prev,
      status: nextStatus as TrackedAnalysisStatus,
      hitPrice: finiteOrNull(body.hitPrice) ?? prev.hitPrice,
      targetHitAt: finiteOrNull(body.targetHitAt) ?? prev.targetHitAt,
      peakPriceReached: finiteOrNull(body.peakPriceReached) ?? prev.peakPriceReached,
      peakGainPct: finiteOrNull(body.peakGainPct) ?? prev.peakGainPct,
      lockedGainPct: finiteOrNull(body.lockedGainPct) ?? prev.lockedGainPct,
      note: typeof body.note === 'string' ? body.note.trim().slice(0, 160) : prev.note,
      updatedAt: now,
    };

    records[idx] = updated;
    writeUserHistory(userId, records);
    res.json({
      record: updated,
      records: readUserHistory(userId),
    });
  });

  app.delete('/api/user/history/:recordId', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { recordId } = req.params;
    if (!SAFE_USER_ID_REGEX.test(recordId)) {
      res.status(400).json({ error: 'Invalid record identifier.' });
      return;
    }

    const records = readUserHistory(userId);
    const exists = records.some((r) => r.id === recordId);
    if (!exists) {
      res.status(404).json({ error: 'Analysis history entry not found.' });
      return;
    }

    const filtered = records.filter((r) => r.id !== recordId);
    writeUserHistory(userId, filtered);
    res.json({
      deletedId: recordId,
      records: readUserHistory(userId),
    });
  });

  return {
    requireAuth: requireAuth as RequestHandler,
    requireAdvanceAuth: requireAdvanceAuth as RequestHandler,
  };
}
