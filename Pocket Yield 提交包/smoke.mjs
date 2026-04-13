import { spawn } from 'node:child_process';

const baseUrl = 'http://localhost:3000';

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer() {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
    } catch {}
    await wait(400);
  }
  throw new Error('Local server did not become ready in time.');
}

async function fetchJson(path) {
  const response = await fetch(`${baseUrl}${path}`);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${path} failed with ${response.status}: ${text}`);
  }
  return response.json();
}

function pickInputForProfile(discover, profile) {
  const chainId = profile.vault.chainId;
  const tokenOptions = discover.tokenOptions[String(chainId)] || [];
  const underlying = profile.vault.underlyingTokens?.[0];
  const recommended = profile.recommendedSourceToken;
  const token =
    tokenOptions.find((item) => item.address.toLowerCase() === recommended?.address?.toLowerCase()) ||
    tokenOptions.find((item) => item.address.toLowerCase() === underlying?.address?.toLowerCase()) ||
    tokenOptions[0];

  if (!token) {
    throw new Error(`No token option available for profile ${profile.id}`);
  }

  const amount = token.decimals === 6 ? '250000' : '250000000000000000';
  return { chainId, token, amount };
}

async function fetchFirstWorkingQuote(profile, input) {
  const candidateTokens = [
    input.token,
    ...(profile.vault.underlyingTokens || []),
    ...(Array.isArray(input.extraTokens) ? input.extraTokens : [])
  ];
  const seen = new Set();

  for (const token of candidateTokens) {
    if (!token) continue;
    const key = token.address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const amount = token.isNative ? '25000000000000000' : token.decimals <= 6 ? '250000' : '250000000000000000';
    try {
      const quote = await fetchJson(
        `/api/quote?fromChain=${profile.vault.chainId}&toChain=${profile.vault.chainId}&fromToken=${token.address}&toToken=${profile.vault.address}&fromAddress=0x000000000000000000000000000000000000dead&toAddress=0x000000000000000000000000000000000000dead&fromAmount=${amount}`
      );
      return { quote, token };
    } catch {}
  }

  throw new Error(`No working quote found for profile ${profile.id}`);
}

async function run() {
  const server = spawn('node', ['server.mjs'], {
    cwd: process.cwd(),
    stdio: 'ignore',
    windowsHide: true
  });

  try {
    await waitForServer();

    const discover = await fetchJson('/api/discover');
    const safe = discover.featuredProfiles.find((profile) => profile.id === 'safe');
    const edge = discover.featuredProfiles.find((profile) => profile.id === 'edge');

    if (!safe || !edge) {
      throw new Error('Expected safe and edge profiles in discovery payload.');
    }

    const safeInput = pickInputForProfile(discover, safe);
    const edgeInput = pickInputForProfile(discover, edge);

    safeInput.extraTokens = discover.tokenOptions[String(safe.vault.chainId)] || [];
    edgeInput.extraTokens = discover.tokenOptions[String(edge.vault.chainId)] || [];

    const { quote: safeQuote, token: safeToken } = await fetchFirstWorkingQuote(safe, safeInput);
    const { quote: edgeQuote, token: edgeToken } = await fetchFirstWorkingQuote(edge, edgeInput);

    const portfolio = await fetchJson('/api/portfolio?address=0x000000000000000000000000000000000000dead');

    console.log('Smoke test passed.');
    console.log(`Discovery profiles: ${discover.featuredProfiles.map((profile) => profile.name).join(', ')}`);
    console.log(`Safe route: ${safeToken.symbol} -> ${safeQuote.action?.toToken?.symbol} (${safeQuote.includedSteps?.length || 0} steps)`);
    console.log(`Edge route: ${edgeToken.symbol} -> ${edgeQuote.action?.toToken?.symbol} (${edgeQuote.includedSteps?.length || 0} steps)`);
    console.log(`Portfolio response positions: ${portfolio.positions?.length || 0}`);
  } finally {
    server.kill('SIGTERM');
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
