import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, 'public');
const port = Number(process.env.PORT || 3000);
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const EARN_API = 'https://earn.li.fi';
const COMPOSER_API = 'https://li.quest';
const DISCOVERY_TTL_MS = 5 * 60 * 1000;

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8'
};

const chainCatalog = {
  1: {
    chainId: 1,
    name: 'Ethereum',
    shortName: 'Ethereum',
    accent: '#8aa4ff',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://ethereum-rpc.publicnode.com'],
    blockExplorerUrls: ['https://etherscan.io']
  },
  10: {
    chainId: 10,
    name: 'Optimism',
    shortName: 'Optimism',
    accent: '#ff5a5a',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://mainnet.optimism.io'],
    blockExplorerUrls: ['https://optimistic.etherscan.io']
  },
  8453: {
    chainId: 8453,
    name: 'Base',
    shortName: 'Base',
    accent: '#2f74ff',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://mainnet.base.org'],
    blockExplorerUrls: ['https://basescan.org']
  },
  42161: {
    chainId: 42161,
    name: 'Arbitrum',
    shortName: 'Arbitrum',
    accent: '#4d8cff',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: ['https://arb1.arbitrum.io/rpc'],
    blockExplorerUrls: ['https://arbiscan.io']
  }
};

const curatedTokens = {
  1: [
    { symbol: 'ETH', name: 'Ether', address: ZERO_ADDRESS, decimals: 18, isNative: true },
    { symbol: 'USDC', name: 'USD Coin', address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
    { symbol: 'USDT', name: 'Tether USD', address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 }
  ],
  10: [
    { symbol: 'ETH', name: 'Ether', address: ZERO_ADDRESS, decimals: 18, isNative: true },
    { symbol: 'USDC', name: 'USD Coin', address: '0x0b2C639c533813f4Aa9D7837CaF62653d097Ff85', decimals: 6 }
  ],
  8453: [
    { symbol: 'ETH', name: 'Ether', address: ZERO_ADDRESS, decimals: 18, isNative: true },
    { symbol: 'USDC', name: 'USD Coin', address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
    { symbol: 'EURC', name: 'EURC', address: '0x60a3e35cc302bfa44cb288bc5a4f316fdb1adb42', decimals: 6 }
  ],
  42161: [
    { symbol: 'ETH', name: 'Ether', address: ZERO_ADDRESS, decimals: 18, isNative: true },
    { symbol: 'USDC', name: 'USD Coin', address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
    { symbol: 'USDT', name: 'Tether USD', address: '0xFd086bC7CD5C481DCC9C85ebe478A1C0b69FCbb9', decimals: 6 }
  ]
};

const protocolQuality = {
  'aave-v3': 9,
  'morpho-v1': 9,
  'morpho-v2': 9,
  'spark': 9,
  'euler-v2': 8,
  'ether.fi-stake': 7.5,
  'ethena-usde': 7,
  'yo-protocol': 6.5,
  'pendle': 6.5,
  'fluid': 7.5
};

const vaultCache = {
  generatedAt: 0,
  vaults: [],
  inflight: null
};

const strategyDefinitions = [
  {
    id: 'safe',
    name: 'Safe Parking',
    nameZh: '稳健停泊',
    badge: 'Calm',
    accent: '#0f7b5f',
    description: 'Stablecoin-first, larger TVL, and fewer surprises.',
    descriptionZh: '优先稳定币、大体量金库、尽量减少惊喜与惊吓。',
    filter: (vault) =>
      Boolean(chainCatalog[vault.chainId]) &&
      vault.isTransactional &&
      vault.isRedeemable &&
      vault.isStable &&
      !vault.hasIlRisk &&
      vault.tvlUsd >= 5_000_000 &&
      vault.apyTotal >= 4 &&
      vault.apyTotal <= 10,
    score: (vault) =>
      38 +
      scoreBase(vault) +
      bounded(vault.tvlUsd / 5_000_000, 0, 16) +
      bounded(vault.protocolScore, 0, 9) +
      bounded(10 - Math.abs((vault.apy7d ?? vault.apyTotal) - vault.apyTotal), 0, 10) -
      vault.riskPenalty
  },
  {
    id: 'balanced',
    name: 'Boost Mode',
    nameZh: '收益增强',
    badge: 'Boost',
    accent: '#d66e17',
    description: 'Higher yield, still liquid, still explainable.',
    descriptionZh: '收益更高，但仍保持流动性与可理解性。',
    filter: (vault) =>
      Boolean(chainCatalog[vault.chainId]) &&
      vault.isTransactional &&
      vault.isRedeemable &&
      vault.tvlUsd >= 1_000_000 &&
      vault.apyTotal >= 7 &&
      vault.apyTotal <= 16 &&
      !vault.hasIlRisk,
    score: (vault) =>
      24 +
      scoreBase(vault) +
      bounded(vault.apyTotal * 1.8, 0, 28) +
      bounded(vault.tvlUsd / 3_000_000, 0, 10) -
      vault.riskPenalty * 0.8
  },
  {
    id: 'edge',
    name: 'Edge Play',
    nameZh: '高能试验',
    badge: 'Edge',
    accent: '#b54b7f',
    description: 'For builders willing to chase standout upside.',
    descriptionZh: '适合愿意追求高收益、接受更强波动的玩家。',
    filter: (vault) => Boolean(chainCatalog[vault.chainId]) && vault.isTransactional && vault.apyTotal >= 10 && vault.tvlUsd >= 1_000_000,
    score: (vault) =>
      20 +
      scoreBase(vault) +
      bounded(vault.apyTotal * 2.4, 0, 36) +
      bounded(vault.tvlUsd / 1_500_000, 0, 8) -
      vault.riskPenalty * 0.45
  }
];

function bounded(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function scoreBase(vault) {
  const chainScore = chainCatalog[vault.chainId] ? 8 : 5;
  const stabilityBonus = vault.isStable ? 6 : 0;
  const singleBonus = vault.isSingle ? 4 : 0;
  const historyBonus = vault.apy7d !== null ? 3 : 0;
  return chainScore + stabilityBonus + singleBonus + historyBonus;
}

function parseUsd(value) {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function round(value, digits = 2) {
  return Number.parseFloat(Number(value || 0).toFixed(digits));
}

function normalizeVault(vault) {
  const tags = Array.isArray(vault.tags) ? vault.tags : [];
  const apy = vault.analytics?.apy || {};
  const protocolName = vault.protocol?.name || 'unknown';
  const protocolScore = protocolQuality[protocolName] || 6;
  const apyTotal = Number(apy.total || 0);
  const apyBase = Number(apy.base || 0);
  const apyReward = Number(apy.reward || 0);
  const apy7d = vault.analytics?.apy7d ?? null;
  const tvlUsd = parseUsd(vault.analytics?.tvl?.usd);
  const hasIlRisk = tags.includes('il-risk');
  const isStable = tags.includes('stablecoin');
  const isSingle = tags.includes('single');
  let riskPenalty = 0;

  if (!isStable) riskPenalty += 2.4;
  if (!isSingle) riskPenalty += 1.4;
  if (hasIlRisk) riskPenalty += 4;
  if (tvlUsd < 1_000_000) riskPenalty += 2.2;
  if (apyTotal > 25) riskPenalty += 3.2;
  if (apyReward > apyBase && apyReward > 0) riskPenalty += 1.5;
  if (apy7d === null) riskPenalty += 0.8;

  return {
    ...vault,
    apyTotal,
    apyBase,
    apyReward,
    apy7d,
    tvlUsd,
    isStable,
    isSingle,
    hasIlRisk,
    protocolScore,
    riskPenalty,
    chainName: chainCatalog[vault.chainId]?.name || vault.network,
    primaryAssetSymbol: vault.underlyingTokens?.[0]?.symbol || 'Asset'
  };
}

function buildReasonList(vault) {
  const reasons = [];
  const warnings = [];

  if (vault.isStable) reasons.push('Stablecoin exposure keeps the mental model closer to a savings product.');
  if (vault.tvlUsd >= 10_000_000) reasons.push(`TVL is about $${Math.round(vault.tvlUsd / 1_000_000)}M, which usually signals deeper liquidity.`);
  if (vault.apy7d !== null) reasons.push(`7-day APY signal is ${round(vault.apy7d)}%, so this is not relying on a single fresh snapshot.`);
  if (vault.protocolScore >= 8) reasons.push(`Protocol quality score is strong for ${vault.protocol?.name}.`);
  if (vault.apyReward > 0) warnings.push('Part of the yield comes from incentives, so the headline APY can move faster.');
  if (!vault.isStable) warnings.push('This vault is not stablecoin-denominated, so the deposit asset can swing in price.');
  if (vault.tvlUsd < 1_000_000) warnings.push('TVL is smaller, so depth and resilience are less proven.');
  if (vault.apyTotal > 20) warnings.push('Headline APY is unusually high, which raises the chance of fast changes.');
  if (vault.hasIlRisk) warnings.push('Vault metadata flags impermanent-loss risk.');
  if (vault.apy7d === null) warnings.push('Historical APY data is thin, so trend confidence is lower.');

  if (!reasons.length) reasons.push('Composable route is available and the position is redeemable.');
  return { reasons, warnings };
}

function simplifyVault(vault) {
  return {
    address: vault.address,
    slug: vault.slug,
    name: vault.name,
    network: vault.network,
    chainId: vault.chainId,
    protocol: vault.protocol,
    tags: vault.tags,
    isTransactional: vault.isTransactional,
    isRedeemable: vault.isRedeemable,
    underlyingTokens: vault.underlyingTokens,
    primaryAssetSymbol: vault.primaryAssetSymbol,
    apy: {
      total: round(vault.apyTotal),
      base: round(vault.apyBase),
      reward: round(vault.apyReward),
      apy7d: vault.apy7d === null ? null : round(vault.apy7d)
    },
    tvlUsd: Math.round(vault.tvlUsd),
    updatedAt: vault.analytics?.updatedAt || null
  };
}

function dedupeTokens(tokens) {
  const seen = new Set();
  return tokens.filter((token) => {
    const key = `${token.chainId || ''}:${token.address.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function probeAmountForToken(token) {
  if (token.isNative) return '25000000000000000';
  if (token.decimals <= 6) return '1000000';
  return '1000000000000000000';
}

async function tryQuoteForVault(vault, sourceToken) {
  const params = new URLSearchParams({
    fromChain: String(vault.chainId),
    toChain: String(vault.chainId),
    fromToken: sourceToken.address,
    toToken: vault.address,
    fromAddress: '0x000000000000000000000000000000000000dead',
    toAddress: '0x000000000000000000000000000000000000dead',
    fromAmount: probeAmountForToken(sourceToken)
  });

  try {
    const headers = {};
    if (process.env.LIFI_API_KEY) headers['x-lifi-api-key'] = process.env.LIFI_API_KEY;
    const quote = await fetchJson(`${COMPOSER_API}/v1/quote?${params}`, { headers });
    return {
      ok: true,
      token: sourceToken,
      tool: quote.tool,
      steps: quote.includedSteps?.length || 0
    };
  } catch {
    return { ok: false, token: sourceToken };
  }
}

async function pickBestSourceToken(vault) {
  const curated = curatedTokens[vault.chainId] || [];
  const baseTokens = (vault.underlyingTokens || []).map((token) => ({
    ...token,
    chainId: vault.chainId
  }));
  const candidates = dedupeTokens([...baseTokens, ...curated]);

  for (const token of candidates) {
    const result = await tryQuoteForVault(vault, token);
    if (result.ok) return result;
  }

  return {
    ok: false,
    token: candidates[0] || null,
    tool: null,
    steps: 0
  };
}

async function buildFeaturedProfiles(vaults) {
  const profiles = [];

  for (const strategy of strategyDefinitions) {
    const candidates = vaults
      .filter(strategy.filter)
      .map((vault) => ({
        vault,
        score: strategy.score(vault)
      }))
      .sort((a, b) => b.score - a.score);

    if (!candidates.length) continue;

    let winner = candidates[0];
    let routeProbe = { ok: false, token: null, tool: null, steps: 0 };

    for (const candidate of candidates.slice(0, 6)) {
      const probe = await pickBestSourceToken(candidate.vault);
      if (probe.ok) {
        winner = candidate;
        routeProbe = probe;
        break;
      }

      if (!routeProbe.token && probe.token) {
        routeProbe = probe;
      }
    }

    const { reasons, warnings } = buildReasonList(winner.vault);
    profiles.push({
      id: strategy.id,
      name: strategy.name,
      nameZh: strategy.nameZh,
      badge: strategy.badge,
      accent: strategy.accent,
      description: strategy.description,
      descriptionZh: strategy.descriptionZh,
      score: round(winner.score),
      vault: simplifyVault(winner.vault),
      reasons,
      warnings,
      recommendedSourceToken: routeProbe.token,
      routePreview: {
        ready: routeProbe.ok,
        tool: routeProbe.tool,
        steps: routeProbe.steps
      }
    });
  }

  return profiles;
}

async function buildDiscoveryPayload(vaults) {
  const featuredProfiles = await buildFeaturedProfiles(vaults);
  const showcase = vaults
    .filter((vault) => vault.isTransactional && vault.tvlUsd >= 1_000_000)
    .sort((a, b) => b.apyTotal - a.apyTotal)
    .slice(0, 8)
    .map(simplifyVault);

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      vaults: vaults.length,
      transactionalVaults: vaults.filter((vault) => vault.isTransactional).length,
      chains: [...new Set(vaults.map((vault) => vault.chainId))].length
    },
    featuredProfiles,
    showcase,
    chainOptions: Object.values(chainCatalog),
    tokenOptions: curatedTokens
  };
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const text = await response.text();
    const error = new Error(`Request failed with ${response.status}`);
    error.statusCode = response.status;
    error.body = text;
    throw error;
  }
  return response.json();
}

async function fetchAllVaults() {
  const fresh = Date.now() - vaultCache.generatedAt < DISCOVERY_TTL_MS;
  if (fresh && vaultCache.vaults.length) return vaultCache.vaults;
  if (vaultCache.inflight) return vaultCache.inflight;

  vaultCache.inflight = (async () => {
    const allVaults = [];
    let cursor = '';

    while (true) {
      const params = new URLSearchParams({
        limit: '100',
        minTvlUsd: '100000',
        sortBy: 'apy'
      });
      if (cursor) params.set('cursor', cursor);
      const page = await fetchJson(`${EARN_API}/v1/earn/vaults?${params}`);
      allVaults.push(...(page.data || []).map(normalizeVault));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }

    vaultCache.generatedAt = Date.now();
    vaultCache.vaults = allVaults;
    vaultCache.inflight = null;
    return allVaults;
  })().catch((error) => {
    vaultCache.inflight = null;
    throw error;
  });

  return vaultCache.inflight;
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(JSON.stringify(data));
}

function sendError(response, statusCode, message, details = null) {
  sendJson(response, statusCode, {
    error: message,
    details
  });
}

async function serveStatic(requestPath, response) {
  const safePath = requestPath === '/' ? '/index.html' : requestPath;
  const filePath = path.join(publicDir, path.normalize(safePath));

  if (!filePath.startsWith(publicDir)) {
    sendError(response, 403, 'Forbidden');
    return;
  }

  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath);
    response.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream'
    });
    response.end(content);
  } catch {
    sendError(response, 404, 'Not found');
  }
}

function copyQueryParams(source, allowedKeys) {
  const params = new URLSearchParams();
  for (const key of allowedKeys) {
    const value = source.get(key);
    if (value !== null && value !== '') params.set(key, value);
  }
  return params;
}

const server = http.createServer(async (request, response) => {
  if (!request.url) {
    sendError(response, 400, 'Missing request URL');
    return;
  }

  const incomingUrl = new URL(request.url, `http://localhost:${port}`);

  try {
    if (incomingUrl.pathname === '/api/health') {
      sendJson(response, 200, { ok: true, now: new Date().toISOString() });
      return;
    }

    if (incomingUrl.pathname === '/api/discover') {
      const vaults = await fetchAllVaults();
      sendJson(response, 200, await buildDiscoveryPayload(vaults));
      return;
    }

    if (incomingUrl.pathname === '/api/portfolio') {
      const address = incomingUrl.searchParams.get('address');
      if (!address) {
        sendError(response, 400, 'address is required');
        return;
      }

      const payload = await fetchJson(`${EARN_API}/v1/earn/portfolio/${address}/positions`);
      sendJson(response, 200, payload);
      return;
    }

    if (incomingUrl.pathname === '/api/quote') {
      const requiredKeys = ['fromChain', 'toChain', 'fromToken', 'toToken', 'fromAddress', 'toAddress', 'fromAmount'];
      for (const key of requiredKeys) {
        if (!incomingUrl.searchParams.get(key)) {
          sendError(response, 400, `${key} is required`);
          return;
        }
      }

      const params = copyQueryParams(incomingUrl.searchParams, [
        'fromChain',
        'toChain',
        'fromToken',
        'toToken',
        'fromAddress',
        'toAddress',
        'fromAmount',
        'slippage'
      ]);

      const headers = {};
      if (process.env.LIFI_API_KEY) headers['x-lifi-api-key'] = process.env.LIFI_API_KEY;
      const payload = await fetchJson(`${COMPOSER_API}/v1/quote?${params}`, { headers });
      sendJson(response, 200, payload);
      return;
    }

    await serveStatic(incomingUrl.pathname, response);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    sendError(response, statusCode, error.message || 'Unexpected error', error.body || null);
  }
});

server.listen(port, () => {
  console.log(`Pocket Yield server running on http://localhost:${port}`);
});
