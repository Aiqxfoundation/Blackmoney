export type RewardAsset = 'GEM' | 'DIAMOND';
export type RewardRedemptionKind =
  | 'INSTANT_CREDITS'
  | 'ADVANCE_UNLOCK'
  | 'AIRDROP_CLAIM'
  | 'REWARD_VOUCHER';
export type RewardRedemptionStatus = 'COMPLETED' | 'PENDING' | 'FULFILLED' | 'REFUNDED';

export interface UserRewardLedgerItem {
  id: string;
  asset: RewardAsset;
  delta: number;
  reason: string;
  createdAt: number;
}

export interface RewardCatalogItem {
  id: string;
  title: string;
  subtitle: string;
  asset: RewardAsset;
  cost: number;
  kind: RewardRedemptionKind;
  requiresAirdropOpen: boolean;
  creditsGranted?: number;
}

export interface UserRewardRedemption {
  id: string;
  userId: string;
  username: string;
  phone: string;
  rewardId: string;
  rewardTitle: string;
  asset: RewardAsset;
  cost: number;
  kind: RewardRedemptionKind;
  status: RewardRedemptionStatus;
  ticketCode: string;
  payoutNote: string | null;
  adminNote: string | null;
  createdAt: number;
  resolvedAt: number | null;
}

export interface UserCreditLedgerItem {
  id: string;
  delta: number;
  reason: string;
  createdAt: number;
}

export const HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD = 2 as const;
export const HARDCODED_VERIFIED_REFERRAL_GEM_REWARD = 10 as const;
export const HARDCODED_ADVANCE_REFERRAL_GEM_REWARD = 10 as const;
export const HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD = 0 as const;

export interface InvitedTeamMember {
  id: string;
  username: string;
  phoneMasked: string;
  joinedAt: number;
  isVerified: boolean;
  verifiedCreditAwarded: boolean;
  verifiedGemAwarded: boolean;
  premiumActive: boolean;
  advanceDiamondAwarded: boolean;
}

export type VerificationStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface UserVerificationState {
  status: VerificationStatus;
  isVerified: boolean;
  adminWhatsappNumber: string;
  requestedAt: number | null;
  cooldownEndsAt?: number | null;
  verifiedAt: number | null;
  submittedUsername: string | null;
  submittedPhone: string | null;
  registeredPhone?: string | null;
  note: string | null;
}

export interface UserProfileData {
  credits: number;
  gems: number;
  diamonds: number;
  airdropRedemptionOpen: boolean;
  rewardCatalog: RewardCatalogItem[];
  unlimitedAccess: boolean;
  referralCode: string;
  referredByUsername: string | null;
  verification: UserVerificationState;
  dailyCheckin: {
    todayUtc: string;
    claimedToday: boolean;
    lastCheckinAt: number | null;
    streak: number;
    rewardPerDay: number;
  };
  tasks: {
    followWhatsapp: {
      claimed: boolean;
      claimedAt: number | null;
      reward: number;
    };
    followX: {
      claimed: boolean;
      claimedAt: number | null;
      enabled: boolean;
    };
    inviteThree: {
      claimed: boolean;
      claimedAt: number | null;
      progress: number;
      target: number;
      reward: number;
    };
  };
  mining?: UserMiningState;
}

export type MiningStatus = 'IDLE' | 'ACTIVE' | 'COMPLETED';

export interface UserMiningState {
  status: MiningStatus;
  serverNow: number;
  cycleDurationMs: number;
  startedAt: number | null;
  endsAt: number | null;
  ratePerHour: number;
  baseRatePerHour: number;
  teamBonusPerHour: number;
  teamBonusCap: number;
  teamBonusPerUser: number;
  estimatedRatePerHour: number;
  invitedCount: number;
  claimedGems: number;
  accruedTotal: number;
  claimableGems: number;
  cycleTotalGems: number;
  totalMinedGems: number;
  sessionsCompleted: number;
}

export interface UserProfileResponse {
  user: PublicAuthUser;
  profile: UserProfileData;
  invitedTeam: InvitedTeamMember[];
  ledger: UserCreditLedgerItem[];
  rewardLedger: UserRewardLedgerItem[];
  redemptions: UserRewardRedemption[];
  awarded?: number;
}

export interface RedeemRewardResponse extends UserProfileResponse {
  ok: boolean;
  redemption: UserRewardRedemption;
}

export interface ConsumeCreditResponse {
  ok: boolean;
  unlimited: boolean;
  deducted: number;
  user: PublicAuthUser;
}

export interface PublicAuthUser {
  id: string;
  username: string;
  phoneMasked: string;
  premiumActive: boolean;
  isAdmin: boolean;
  twoFactorEnabled?: boolean;
  credits: number;
  gems: number;
  diamonds: number;
  unlimitedAccess: boolean;
  referralCode: string;
  verificationStatus: VerificationStatus;
  isVerified: boolean;
  verificationRequestedAt: number | null;
  verifiedAt: number | null;
  verificationNote: string | null;
  dailyLockedPairs?: string[];
}

export interface AuthSessionResponse {
  user: PublicAuthUser | null;
  token?: string;
  accessCodeConfigured: boolean;
  canSetupInitialCode: boolean;
}

export interface AdminStatusResponse {
  twoFactorEnabled: boolean;
  adminSessionValid: boolean;
  adminToken?: string;
}

export interface AdminTwoFactorSetupResponse {
  secretBase32: string;
  otpauthUri: string;
  accountLabel: string;
}

export interface AdminTwoFactorConfirmResponse {
  adminToken: string;
  recoveryCodes: string[];
  twoFactorEnabled: boolean;
}

export interface AdminTwoFactorVerifyResponse {
  adminToken: string;
  usedRecoveryCode: boolean;
  remainingRecoveryCodes: number;
}

export interface AdminManagedUser {
  id: string;
  username: string;
  phone: string;
  phoneMasked: string;
  premiumActive: boolean;
  isAdmin: boolean;
  createdAt: number;
  activatedAt: number | null;
  gems: number;
  diamonds: number;
  referralCount: number;
  verificationStatus: VerificationStatus;
  isVerified: boolean;
  verificationRequestedAt: number | null;
  verifiedAt: number | null;
  verificationSubmittedUsername: string | null;
  verificationSubmittedPhone: string | null;
  verificationNote: string | null;
}

export type AccessCodeStatus = 'UNUSED' | 'REDEEMED' | 'REVOKED';

export interface AdminManagedAccessCode {
  id: string;
  maskedCode: string;
  note: string;
  status: AccessCodeStatus;
  createdAt: number;
  redeemedByUsername: string | null;
  redeemedByPhone: string | null;
  redeemedAt: number | null;
  revokedAt: number | null;
}

export interface GeneratedAccessCodeItem {
  id: string;
  plaintextCode: string;
  maskedCode: string;
  note: string;
  createdAt: number;
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    premiumUsers: number;
    pendingUsers: number;
    pendingVerifications: number;
    verifiedUsers: number;
    unusedCodes: number;
    redeemedCodes: number;
    revokedCodes: number;
    totalGems: number;
    totalDiamonds: number;
    pendingRedemptions: number;
    totalRedemptions: number;
    airdropRedemptionOpen: boolean;
    adminUsername: string;
    adminPhone: string;
    adminVerificationWhatsapp: string;
    remainingRecoveryCodes: number;
  };
  accessCodeConfig: {
    envOverrideActive: boolean;
  };
  users: AdminManagedUser[];
  accessCodes: AdminManagedAccessCode[];
  redemptions: UserRewardRedemption[];
}

export class AuthRequestError extends Error {
  status: number;
  field?: string;
  code?: string;

  constructor(message: string, status: number, field?: string, code?: string) {
    super(message);
    this.name = 'AuthRequestError';
    this.status = status;
    this.field = field;
    this.code = code;
  }
}

async function safeReadJson<T>(res: Response): Promise<T | null> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    return null;
  }
  return JSON.parse(trimmed) as T;
}

async function requestAuth<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let field: string | undefined;
    let code: string | undefined;
    try {
      const data = await safeReadJson<{ error?: unknown; field?: unknown; code?: unknown }>(res);
      if (typeof data?.error === 'string' && data.error.trim().length > 0) {
        message = data.error;
      }
      if (typeof data?.field === 'string') {
        field = data.field;
      }
      if (typeof data?.code === 'string') {
        code = data.code;
      }
    } catch {
      // Ignore invalid JSON error bodies
    }
    throw new AuthRequestError(message, res.status, field, code);
  }
  const parsed = await safeReadJson<T>(res);
  if (parsed === null) {
    throw new AuthRequestError('Server returned an unexpected empty or HTML response.', 502);
  }
  return parsed;
}

function adminHeaders(token: string, adminToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (adminToken) {
    headers['X-Admin-Token'] = adminToken;
  }
  return headers;
}

export const AuthService = {
  getSession(token?: string | null): Promise<AuthSessionResponse> {
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return requestAuth<AuthSessionResponse>('/api/auth/session', {
      method: 'GET',
      headers,
    });
  },

  checkUsernameAvailability(username: string): Promise<{
    valid: boolean;
    available: boolean;
    reason?: string;
  }> {
    return requestAuth<{ valid: boolean; available: boolean; reason?: string }>(
      `/api/auth/username-available?username=${encodeURIComponent(username)}`,
      { method: 'GET' }
    );
  },

  signup(params: {
    username: string;
    phone?: string;
    password: string;
    referralCode?: string;
  }): Promise<AuthSessionResponse> {
    return requestAuth<AuthSessionResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  login(params: {
    identifier: string;
    password: string;
  }): Promise<AuthSessionResponse> {
    return requestAuth<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestAuth<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  activate(params: {
    token: string;
    accessCode: string;
  }): Promise<AuthSessionResponse> {
    return requestAuth<AuthSessionResponse>('/api/auth/activate', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.token}`,
      },
      body: JSON.stringify({
        accessCode: params.accessCode,
      }),
    });
  },

  getAdminStatus(token: string, adminToken?: string | null): Promise<AdminStatusResponse> {
    return requestAuth<AdminStatusResponse>('/api/admin/status', {
      method: 'GET',
      headers: adminHeaders(token, adminToken),
    });
  },

  startAdminTwoFactorSetup(token: string): Promise<AdminTwoFactorSetupResponse> {
    return requestAuth<AdminTwoFactorSetupResponse>('/api/admin/2fa/setup/start', {
      method: 'POST',
      headers: adminHeaders(token),
    });
  },

  confirmAdminTwoFactorSetup(
    token: string,
    code: string
  ): Promise<AdminTwoFactorConfirmResponse> {
    return requestAuth<AdminTwoFactorConfirmResponse>('/api/admin/2fa/setup/confirm', {
      method: 'POST',
      headers: adminHeaders(token),
      body: JSON.stringify({ code }),
    });
  },

  verifyAdminTwoFactor(token: string, code: string): Promise<AdminTwoFactorVerifyResponse> {
    return requestAuth<AdminTwoFactorVerifyResponse>('/api/admin/2fa/verify', {
      method: 'POST',
      headers: adminHeaders(token),
      body: JSON.stringify({ code }),
    });
  },

  lockAdminTwoFactor(token: string): Promise<{ locked: boolean }> {
    return requestAuth<{ locked: boolean }>('/api/admin/2fa/lock', {
      method: 'POST',
      headers: adminHeaders(token),
    });
  },

  getAdminOverview(token: string, adminToken: string): Promise<AdminOverviewResponse> {
    return requestAuth<AdminOverviewResponse>('/api/admin/overview', {
      method: 'GET',
      headers: adminHeaders(token, adminToken),
    });
  },

  generateAccessCodes(
    token: string,
    adminToken: string,
    params: { count: number; note?: string }
  ): Promise<{ generated: GeneratedAccessCodeItem[] }> {
    return requestAuth('/api/admin/access-codes/generate', {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
      body: JSON.stringify(params),
    });
  },

  revokeAccessCode(
    token: string,
    adminToken: string,
    codeId: string
  ): Promise<{ code: AdminManagedAccessCode }> {
    return requestAuth(`/api/admin/access-codes/${encodeURIComponent(codeId)}/revoke`, {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
    });
  },

  setUserPremiumAccess(
    token: string,
    adminToken: string,
    userId: string,
    premiumActive: boolean
  ): Promise<{ user: AdminManagedUser }> {
    return requestAuth(`/api/admin/users/${encodeURIComponent(userId)}/access`, {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
      body: JSON.stringify({ premiumActive }),
    });
  },

  setUserVerificationStatus(
    token: string,
    adminToken: string,
    userId: string,
    action: 'APPROVE' | 'REJECT',
    reason?: string
  ): Promise<{ user: AdminManagedUser }> {
    return requestAuth(`/api/admin/users/${encodeURIComponent(userId)}/verification`, {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
      body: JSON.stringify({ action, ...(reason ? { reason } : {}) }),
    });
  },

  deleteUserAccount(
    token: string,
    adminToken: string,
    userId: string
  ): Promise<{ deletedId: string }> {
    return requestAuth(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: adminHeaders(token, adminToken),
    });
  },

  regenerateAdminRecoveryCodes(
    token: string,
    adminToken: string,
    code: string
  ): Promise<{ recoveryCodes: string[] }> {
    return requestAuth('/api/admin/2fa/recovery/regenerate', {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
      body: JSON.stringify({ code }),
    });
  },

  resetAdminTwoFactor(
    token: string,
    adminToken: string,
    code: string
  ): Promise<{ reset: boolean } & AdminTwoFactorSetupResponse> {
    return requestAuth('/api/admin/2fa/reset', {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
      body: JSON.stringify({ code }),
    });
  },

  getProfile(token: string): Promise<UserProfileResponse> {
    return requestAuth<UserProfileResponse>('/api/user/profile', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  },

  dailyCheckin(token: string): Promise<UserProfileResponse> {
    return requestAuth<UserProfileResponse>('/api/user/profile/checkin', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
  },

  claimProfileTask(
    token: string,
    taskId: 'whatsapp' | 'invite_3'
  ): Promise<UserProfileResponse> {
    return requestAuth<UserProfileResponse>('/api/user/profile/tasks/claim', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ taskId }),
    });
  },

  startMining(token: string): Promise<UserProfileResponse & { ok: boolean }> {
    return requestAuth<UserProfileResponse & { ok: boolean }>('/api/user/mining/start', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
  },

  claimMining(token: string): Promise<UserProfileResponse & { ok: boolean; awarded: number }> {
    return requestAuth<UserProfileResponse & { ok: boolean; awarded: number }>(
      '/api/user/mining/claim',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      }
    );
  },

  requestWhatsappVerification(
    token: string,
    params?: { username?: string; phone?: string }
  ): Promise<UserProfileResponse> {
    return requestAuth<UserProfileResponse>('/api/user/profile/verification/request', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params ?? {}),
    });
  },

  consumeAnalyzeCredit(
    token: string,
    params: { symbol: string; timeframe: string }
  ): Promise<ConsumeCreditResponse> {
    return requestAuth<ConsumeCreditResponse>('/api/user/credits/consume', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
  },

  redeemReward(
    token: string,
    params: { rewardId: string; payoutNote?: string }
  ): Promise<RedeemRewardResponse> {
    return requestAuth<RedeemRewardResponse>('/api/user/rewards/redeem', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
  },

  toggleAirdropRedemptions(
    token: string,
    adminToken: string,
    open: boolean
  ): Promise<{ airdropRedemptionOpen: boolean }> {
    return requestAuth<{ airdropRedemptionOpen: boolean }>('/api/admin/rewards/airdrop-toggle', {
      method: 'POST',
      headers: adminHeaders(token, adminToken),
      body: JSON.stringify({ open }),
    });
  },

  resolveRewardRedemption(
    token: string,
    adminToken: string,
    redemptionId: string,
    action: 'FULFILL' | 'REFUND',
    adminNote?: string
  ): Promise<{ redemption: UserRewardRedemption }> {
    return requestAuth<{ redemption: UserRewardRedemption }>(
      `/api/admin/rewards/redemptions/${encodeURIComponent(redemptionId)}`,
      {
        method: 'POST',
        headers: adminHeaders(token, adminToken),
        body: JSON.stringify({ action, ...(adminNote ? { adminNote } : {}) }),
      }
    );
  },
};
