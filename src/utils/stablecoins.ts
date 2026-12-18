// Centralized stablecoin, fiat-pegged, and tokenized stock/ETF (bStocks) exclusion filter.
// Ensures BLACKMONEY markets and scanners show pure crypto coins & alts only.

const STABLECOIN_BASE_ASSETS = new Set<string>([
  // Major & Binance-listed USD/Fiat stablecoins (including U = United Stables, KGST, etc.)
  'U',
  'KGST',
  'USDT',
  'USDC',
  'FDUSD',
  'TUSD',
  'USDP',
  'DAI',
  'BUSD',
  'USDE',
  'SUSDE',
  'USD1',
  'USDD',
  'USDS',
  'SUSDS',
  'USDJ',
  'XUSD',
  'BFUSD',
  'LDUSDT',
  'RWUSD',
  'GUSD',
  'LUSD',
  'FRAX',
  'SUSD',
  'CUSD',
  'OUSD',
  'USD0',
  'USD0PP',
  'PYUSD',
  'RLUSD',
  'UST',
  'USTC',
  'USDB',
  'USDX',
  'USDY',
  'USDG',
  'USDQ',
  'USDR',
  'USDT0',
  'USDN',
  'USDK',
  'USDM',
  'USDF',
  'USDL',
  'USDO',
  'USDH',
  'USDZ',
  'MUSD',
  'ZUSD',
  'YUSD',
  'EUSD',
  'AUSD',
  'CRVUSD',
  'FRXUSD',
  'DOLA',
  'MIM',
  'ALUSD',
  'FEI',
  'HUSD',
  'GHO',
  'HONEY',
  'USR',
  'SDAI',
  'VAI',
  'TOR',
  'PAX',
  'DUSD',
  'VUSD',
  'NUSD',
  'RUSD',
  'USX',
  'EURR',
  // EUR & non-USD fiat-pegged stablecoins / fiat spot tickers
  'EUR',
  'EURI',
  'EURC',
  'EURS',
  'EURT',
  'AEUR',
  'CEUR',
  'AGEUR',
  'EURA',
  'GBP',
  'GBPT',
  'BGBP',
  'AUD',
  'TAUD',
  'CAD',
  'TCAD',
  'CHF',
  'VCHF',
  'JPY',
  'GYEN',
  'JPYC',
  'BRL',
  'BRZ',
  'TRY',
  'BTRY',
  'ARS',
  'BIDR',
  'IDRT',
  'NGN',
  'RUB',
  'UAH',
  'ZAR',
  'MXN',
  'CNHT',
  'XSGD',
  'SGD',
  'HKD',
  'KRW',
  'INR',
  'VND',
  'PLN',
  'RON',
  'CZK',
  'KZT',
  'SYRUPUSDC',
]);

// Tokenized equities & ETFs (Binance bStocks & xStocks)
const STOCK_AND_ETF_BASE_ASSETS = new Set<string>([
  'MUB',
  'CRCLB',
  'NVDAB',
  'SNDKB',
  'TSLAB',
  'SPCXB',
  'AMDB',
  'EWYB',
  'INTCB',
  'MSTRB',
  'LITEB',
  'METAB',
  'MSFTB',
  'PLTRB',
  'QQQB',
  'CBRSB',
  'COINB',
  'DRAMB',
  'GLWB',
  'GOOGLB',
  'NBISB',
  'QCOMB',
  'SOXLB',
  'SPYB',
  'WDCB',
  'SKHYB',
  'AAOIB',
  'ARMB',
  'AVGOB',
  'BABAB',
  'HOODB',
  'IBMB',
  'MRVLB',
  'NOKB',
  'TSMB',
  'RKLBB',
  'AXTIB',
  'CRWVB',
  'INTWB',
  'KORUB',
  'MUUB',
  'MVLLB',
  'ORCLB',
  'QNTB',
  'SNXXB',
  'TQQQB',
  'AAPLB',
  'AMATB',
  'AMZNB',
  'BEB',
  'DELLB',
  'FLNCB',
  'GSB',
  'PYPLB',
  'SMHB',
  'SOXSB',
  'ASMLB',
  'ASTSB',
  'BMNRB',
  'COHRB',
  'CRDOB',
  'IRENB',
  'NFLXB',
  'SMCIB',
  'USARB',
  'ALABB',
  'GMEB',
  'DJTB',
  'CRWDB',
  'MRNAB',
  'SQQQB',
  'STXB',
  'CRMB',
  'HIMSB',
  'BNCB',
  'GPROB',
  'RDDTB',
  'AGPUB',
  'AMCB',
  'CYPHB',
  'ADBEB',
  'FWDIB',
  'HPEB',
  'PDDB',
  'SHAZB',
  'WENB',
  'ZMB',
  'USDEB',
  'SECZB',
  'LLYB',
  'JPMB',
  'BBB',
  'MDBB',
  'PENGB',
  'UVXYB',
  'BOTB',
  'KSTRB',
  'TMFB',
  'VSTB',
  'BRKBB',
  'APPB',
  'BSPB',
  'GEVB',
  'SKDDB',
  'SKUUB',
  'EWJB',
  'EWTB',
  'EWZB',
  'EWZSB',
  'IWMB',
  'MELIB',
  'NUB',
  'ANTB',
  'ARTYB',
  'FRHCB',
  'IBITB',
  'IGVB',
  'SOXXB',
  'TTWOB',
  'TENCENTB',
  'MINIMAXB',
  'ZHIPUB',
  'XIAOMIB',
  'ZHONGJIB',
  'COSTB',
  'BYDB',
  'GIGADEVB',
  'POPMARTB',
]);

const NON_EXCLUDED_CRYPTO_ALLOWLIST = new Set<string>([
  'USUAL', // governance token (USD0 is the stablecoin)
  'ENA',   // Ethena governance (USDE is the stablecoin)
  'MKR',   // Maker governance (DAI/USDS are the stablecoins)
  'SKY',   // Sky governance (USDS is the stablecoin)
  'FXS',   // Frax Share governance (FRAX/FRXUSD are the stablecoins)
  'LQTY',  // Liquity governance (LUSD is the stablecoin)
  'RSR',   // Reserve Rights governance
  'BNB',
  'DGB',
  'TRB',
  'CKB',
  'SHIB',
  'ARB',
  'BB',
  'YB',
]);

function extractBaseAsset(symbolOrBase: string): string {
  const clean = symbolOrBase.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  if (
    STABLECOIN_BASE_ASSETS.has(clean) ||
    STOCK_AND_ETF_BASE_ASSETS.has(clean) ||
    NON_EXCLUDED_CRYPTO_ALLOWLIST.has(clean)
  ) {
    return clean;
  }
  const stripped = clean.replace(/(USDT|USDC|FDUSD|BUSD|TUSD|USDP|USD)$/i, '');
  return stripped.length >= 1 ? stripped : clean;
}

function isPeggedTickerPattern(base: string): boolean {
  if (!base || NON_EXCLUDED_CRYPTO_ALLOWLIST.has(base)) return false;
  if (STABLECOIN_BASE_ASSETS.has(base) || STOCK_AND_ETF_BASE_ASSETS.has(base)) return true;
  if (base.startsWith('USD') || base.endsWith('USD')) return true;
  if (base === 'EUR' || base.startsWith('EUR') || base.endsWith('EUR')) return true;
  return false;
}

const EXCLUDED_NAME_HINTS = [
  'usd coin',
  'tether',
  'first digital usd',
  'paypal usd',
  'ripple usd',
  'trueusd',
  'pax dollar',
  'paxos standard',
  'gemini dollar',
  'binance usd',
  'ethena usde',
  'sky dollar',
  'eurite',
  'euro coin',
  'anchored coins eur',
  'world liberty financial usd',
  'united stables',
  'stablecoin',
  '(bstocks)',
  '（bstocks）',
  'bstock',
];

const EXCLUDED_TAG_SET = new Set<string>([
  'stablecoin',
  'bstocks',
  'fiat',
  'stock',
  'stocks',
  'equity',
  'equities',
  'etf',
]);

export function isDynamicUsdPegStablecoin(
  baseAsset: string,
  lastPrice: number,
  highPrice: number,
  lowPrice: number
): boolean {
  if (!Number.isFinite(lastPrice) || !Number.isFinite(highPrice) || !Number.isFinite(lowPrice)) {
    return false;
  }
  if (NON_EXCLUDED_CRYPTO_ALLOWLIST.has(baseAsset.toUpperCase())) return false;
  if (lastPrice >= 0.985 && lastPrice <= 1.015 && lowPrice > 0) {
    const rangePct = ((highPrice - lowPrice) / lowPrice) * 100;
    if (rangePct < 0.8) {
      return true;
    }
  }
  return false;
}

export function isExcludedNonCryptoAsset(
  symbolOrBase: string,
  nameHint?: string | null,
  tags?: string[] | null,
  isLegalMoney?: boolean,
  isEtf?: boolean
): boolean {
  const clean = symbolOrBase.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return false;
  if (NON_EXCLUDED_CRYPTO_ALLOWLIST.has(clean)) return false;

  if (isLegalMoney || isEtf) return true;

  if (Array.isArray(tags)) {
    for (const tag of tags) {
      if (typeof tag === 'string' && EXCLUDED_TAG_SET.has(tag.trim().toLowerCase())) {
        return true;
      }
    }
  }

  if (STABLECOIN_BASE_ASSETS.has(clean) || STOCK_AND_ETF_BASE_ASSETS.has(clean)) {
    return true;
  }

  const base = extractBaseAsset(clean);
  if (isPeggedTickerPattern(base)) return true;

  if (nameHint) {
    const lowerName = nameHint.trim().toLowerCase();
    if (EXCLUDED_NAME_HINTS.some((hint) => lowerName.includes(hint))) {
      return true;
    }
  }

  return false;
}

// Backwards-compatible alias used across client modules
export function isStablecoinAsset(
  symbolOrBase: string,
  nameHint?: string | null,
  tags?: string[] | null
): boolean {
  return isExcludedNonCryptoAsset(symbolOrBase, nameHint, tags);
}
