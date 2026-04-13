const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const MAX_UINT256 = `0x${'f'.repeat(64)}`;
const ERC20_ALLOWANCE_SELECTOR = '0xdd62ed3e';
const ERC20_APPROVE_SELECTOR = '0x095ea7b3';

const state = {
  discover: null,
  selectedProfileId: 'safe',
  selectedChainId: 1,
  selectedTokenAddress: ZERO_ADDRESS,
  selectedAmount: '0.25',
  walletAddress: '',
  currentChainId: null,
  quote: null,
  portfolio: null,
  busy: false,
  txHash: '',
  previewAddress: '0x000000000000000000000000000000000000dead'
};

const elements = {
  connectButton: document.querySelector('#connectButton'),
  chainSelect: document.querySelector('#chainSelect'),
  tokenSelect: document.querySelector('#tokenSelect'),
  amountInput: document.querySelector('#amountInput'),
  previewButton: document.querySelector('#previewButton'),
  depositButton: document.querySelector('#depositButton'),
  walletStatus: document.querySelector('#walletStatus'),
  profiles: document.querySelector('#profiles'),
  statsGrid: document.querySelector('#statsGrid'),
  quoteSummary: document.querySelector('#quoteSummary'),
  routeSteps: document.querySelector('#routeSteps'),
  vaultStory: document.querySelector('#vaultStory'),
  showcaseGrid: document.querySelector('#showcaseGrid'),
  portfolioPanel: document.querySelector('#portfolioPanel'),
  judgeGrid: document.querySelector('#judgeGrid'),
  comparisonTable: document.querySelector('#comparisonTable')
};

function formatCompactNumber(value) {
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value || 0);
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value >= 100 ? 0 : 2
  }).format(Number(value || 0));
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(2)}%`;
}

function truncateAddress(address) {
  if (!address) return '';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function getSelectedProfile() {
  return state.discover?.featuredProfiles?.find((profile) => profile.id === state.selectedProfileId) || null;
}

function getTokenOptions(chainId = state.selectedChainId) {
  return state.discover?.tokenOptions?.[String(chainId)] || state.discover?.tokenOptions?.[chainId] || [];
}

function getSelectedToken() {
  return getTokenOptions().find((token) => token.address.toLowerCase() === state.selectedTokenAddress.toLowerCase()) || null;
}

function bestForCopy(profile) {
  if (profile.id === 'safe') return 'idle cash, first-time users, treasury-like parking';
  if (profile.id === 'balanced') return 'users who want more yield without giving up clarity';
  return 'users willing to chase upside and accept faster-moving rewards';
}

function rewardMixLabel(vault) {
  const reward = Number(vault.apy.reward || 0);
  const base = Number(vault.apy.base || 0);
  if (reward === 0) return 'Mostly base yield';
  if (reward < base) return 'Base-led + incentive top-up';
  return 'Incentive-heavy headline APY';
}

function buildTradeoffLine(current, other) {
  const lines = [];

  if (current.vault.apy.total < other.vault.apy.total) {
    lines.push(`${other.name} offers more headline APY.`);
  } else if (current.vault.apy.total > other.vault.apy.total) {
    lines.push(`${current.name} offers more headline APY.`);
  }

  if (current.vault.tvlUsd > other.vault.tvlUsd) {
    lines.push(`${current.name} has deeper TVL.`);
  } else if (current.vault.tvlUsd < other.vault.tvlUsd) {
    lines.push(`${other.name} has deeper TVL.`);
  }

  if (Number(current.vault.apy.reward || 0) < Number(other.vault.apy.reward || 0)) {
    lines.push(`${current.name} relies less on incentive APY.`);
  }

  if (!lines.length) {
    lines.push('Both routes are viable, but they optimize for different user moods.');
  }

  return lines.slice(0, 2).join(' ');
}

function alignInputsToProfile(profile) {
  if (!profile) return;
  const targetChainId = profile.vault.chainId;
  const chainTokens = getTokenOptions(targetChainId);
  const recommendedToken = profile.recommendedSourceToken;
  const preferredUnderlying = profile.vault.underlyingTokens?.[0];
  const matchingToken = chainTokens.find(
    (token) =>
      (recommendedToken && token.address.toLowerCase() === recommendedToken.address.toLowerCase()) ||
      (preferredUnderlying && token.address.toLowerCase() === preferredUnderlying.address.toLowerCase())
  );

  if (state.selectedChainId !== targetChainId && chainTokens.length) {
    state.selectedChainId = targetChainId;
  }

  if (matchingToken) {
    state.selectedTokenAddress = matchingToken.address;
  }
}

function setWalletStatus(text, className = '') {
  elements.walletStatus.textContent = text;
  elements.walletStatus.className = `small-note ${className}`.trim();
}

function parseUnits(amount, decimals) {
  const clean = String(amount).trim();
  if (!clean) return null;
  if (!/^\d*\.?\d*$/.test(clean)) return null;

  const [wholePart = '0', fractionPart = ''] = clean.split('.');
  if (fractionPart.length > decimals) return null;
  const whole = wholePart || '0';
  const fraction = `${fractionPart}${'0'.repeat(decimals)}`.slice(0, decimals);
  const normalized = `${whole}${fraction}`.replace(/^0+(?=\d)/, '');
  return normalized || '0';
}

function hexPad(value, bytes = 32) {
  const stripped = value.replace(/^0x/, '').toLowerCase();
  return stripped.padStart(bytes * 2, '0');
}

function encodeAllowance(owner, spender) {
  return `${ERC20_ALLOWANCE_SELECTOR}${hexPad(owner, 32)}${hexPad(spender, 32)}`;
}

function encodeApprove(spender, amountHex) {
  return `${ERC20_APPROVE_SELECTOR}${hexPad(spender, 32)}${hexPad(amountHex, 32)}`;
}

async function callApi(path) {
  const response = await fetch(path);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed with ${response.status}`);
  }
  return response.json();
}

function renderStats() {
  const totals = state.discover?.totals;
  if (!totals) return;

  const cards = [
    { value: totals.vaults, label: 'Vaults surfaced from Earn / Earn 金库总量' },
    { value: totals.transactionalVaults, label: 'Transaction-ready vaults / 可直接执行的金库' },
    { value: totals.chains, label: 'Chains covered / 覆盖链数量' },
    { value: '1 click', label: 'Composer route target / Composer 一键执行' }
  ];

  elements.statsGrid.innerHTML = cards
    .map(
      (card) => `
        <div class="stat-card">
          <strong>${typeof card.value === 'number' ? formatCompactNumber(card.value) : card.value}</strong>
          <span>${card.label}</span>
        </div>
      `
    )
    .join('');
}

function renderProfiles() {
  const profiles = state.discover?.featuredProfiles || [];
  elements.profiles.innerHTML = profiles
    .map((profile) => {
      const active = profile.id === state.selectedProfileId ? 'active' : '';
      const vault = profile.vault;
      return `
        <button class="profile-card ${active}" data-profile="${profile.id}" style="--accent:${profile.accent}">
          <div class="profile-card-top">
            <div>
              <div class="tag-row">
                <span class="tag">${profile.badge}</span>
                <span class="tag">${vault.network}</span>
              </div>
              <h3>${profile.name} / ${profile.nameZh}</h3>
              <p>${profile.description}<br />${profile.descriptionZh}</p>
            </div>
            <div class="apy">${formatPercent(vault.apy.total)}</div>
          </div>

          <div class="vault-meta">
            <div class="meta-row">
              <span>Vault</span>
              <strong>${vault.name}</strong>
            </div>
            <div class="meta-row">
              <span>Protocol</span>
              <strong>${vault.protocol?.name || 'Unknown'}</strong>
            </div>
            <div class="meta-row">
              <span>TVL</span>
              <strong>${formatCurrency(vault.tvlUsd)}</strong>
            </div>
          </div>
        </button>
      `;
    })
    .join('');
}

function renderChainSelect() {
  const chains = state.discover?.chainOptions || [];
  elements.chainSelect.innerHTML = chains
    .map(
      (chain) => `
        <option value="${chain.chainId}" ${chain.chainId === state.selectedChainId ? 'selected' : ''}>
          ${chain.name}
        </option>
      `
    )
    .join('');
}

function renderTokenSelect() {
  const tokens = getTokenOptions();
  if (!tokens.length) {
    elements.tokenSelect.innerHTML = '<option>No tokens available</option>';
    return;
  }

  if (!tokens.some((token) => token.address.toLowerCase() === state.selectedTokenAddress.toLowerCase())) {
    state.selectedTokenAddress = tokens[0].address;
  }

  elements.tokenSelect.innerHTML = tokens
    .map(
      (token) => `
        <option value="${token.address}" ${token.address.toLowerCase() === state.selectedTokenAddress.toLowerCase() ? 'selected' : ''}>
          ${token.symbol} · ${token.name}
        </option>
      `
    )
    .join('');
}

function renderVaultStory() {
  const profile = getSelectedProfile();
  if (!profile) return;
  const vault = profile.vault;
  document.documentElement.style.setProperty('--accent', profile.accent);

  const reasons = profile.reasons.map((reason) => `<div class="reason-chip">${reason}</div>`).join('');
  const warnings = profile.warnings.length
    ? profile.warnings.map((warning) => `<div class="reason-chip">${warning}</div>`).join('')
    : '<div class="reason-chip">No obvious red flags from the Earn metadata we used.</div>';
  const alternatives = (state.discover?.featuredProfiles || [])
    .filter((item) => item.id !== profile.id)
    .map(
      (item) => `
        <div class="reason-chip">
          <strong>${item.name}</strong><br />
          ${buildTradeoffLine(profile, item)}
        </div>
      `
    )
    .join('');

  elements.vaultStory.innerHTML = `
    <div class="tag-row">
      <span class="tag">${profile.badge}</span>
      <span class="tag">${vault.network}</span>
      <span class="tag">${vault.primaryAssetSymbol || vault.underlyingTokens?.[0]?.symbol || 'Asset'}</span>
    </div>

    <h3>${vault.name}</h3>
    <p>
      ${profile.description}
      This route targets <strong>${vault.protocol?.name || 'the protocol'}</strong> on ${vault.network}, using the
      vault address directly as Composer's <code>toToken</code>.
    </p>

    <div class="vault-highlight">
      <div>
        <span>APY</span>
        <strong>${formatPercent(vault.apy.total)}</strong>
      </div>
      <div>
        <span>TVL</span>
        <strong>${formatCurrency(vault.tvlUsd)}</strong>
      </div>
      <div>
        <span>Asset</span>
        <strong>${vault.underlyingTokens?.map((token) => token.symbol).join(', ') || 'Unknown'}</strong>
      </div>
    </div>

    <div>
      <p class="section-kicker">Why it made the cut / 入选理由</p>
      <div class="reasons-list">${reasons}</div>
    </div>

    <div>
      <p class="section-kicker">Things to watch / 需要留意</p>
      <div class="warnings-list">${warnings}</div>
    </div>

    <div>
      <p class="section-kicker">Why not the other two / 为什么不是另外两个</p>
      <div class="warnings-list">${alternatives}</div>
    </div>
  `;
}

function renderShowcase() {
  const showcase = state.discover?.showcase || [];
  elements.showcaseGrid.innerHTML = showcase
    .map(
      (vault) => `
        <article class="showcase-card">
          <div class="showcase-top">
            <div>
              <strong>${vault.name}</strong>
              <p>${vault.protocol?.name || 'Unknown protocol'} · ${vault.network}</p>
            </div>
            <div class="apy">${formatPercent(vault.apy.total)}</div>
          </div>
          <div class="tag-row">${(vault.tags || []).map((tag) => `<span class="tag">${tag}</span>`).join('')}</div>
          <div class="meta-row">
            <span>TVL</span>
            <strong>${formatCurrency(vault.tvlUsd)}</strong>
          </div>
        </article>
      `
    )
    .join('');
}

function renderJudgeGrid() {
  const profile = getSelectedProfile();
  const quote = state.quote;
  const steps = quote?.includedSteps?.length || 0;

  const cards = [
    {
      title: 'Earn discovery',
      body: 'Pocket Yield scores live vault metadata from LI.FI Earn and turns it into comfort-level recommendations.',
      meta: `${state.discover?.totals?.vaults || 0} vaults inspected`
    },
    {
      title: 'Composer execution',
      body: 'The quote preview is not a mock. It comes from /v1/quote and feeds the wallet-ready transaction request.',
      meta: profile?.routePreview?.ready ? `${steps} live route steps` : 'Route is generated on demand'
    },
    {
      title: 'Portfolio proof',
      body: 'After wallet connection, the app reads LI.FI Earn positions so the demo can show before-and-after state.',
      meta: profile ? `${profile.name} is currently selected` : 'No profile selected'
    }
  ];

  elements.judgeGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="judge-card">
          <strong>${card.title}</strong>
          <p>${card.body}</p>
          <span class="selected-chip">${card.meta}</span>
        </article>
      `
    )
    .join('');
}

function renderComparisonTable() {
  const profiles = state.discover?.featuredProfiles || [];
  elements.comparisonTable.innerHTML = profiles
    .map((profile) => {
      const vault = profile.vault;
      const selected = profile.id === state.selectedProfileId ? 'selected' : '';
      return `
        <article class="comparison-card ${selected}">
          <div class="comparison-head">
            <div>
              <span class="selected-chip ${selected ? '' : 'is-ghost'}">${selected ? 'Selected now' : profile.badge}</span>
              <h3>${profile.name}</h3>
              <p>${profile.description}</p>
            </div>
            <div class="apy">${formatPercent(vault.apy.total)}</div>
          </div>

          <div class="comparison-grid">
            <div class="meta-row">
              <span>Best for</span>
              <strong>${bestForCopy(profile)}</strong>
            </div>
            <div class="meta-row">
              <span>Vault</span>
              <strong>${vault.name}</strong>
            </div>
            <div class="meta-row">
              <span>TVL</span>
              <strong>${formatCurrency(vault.tvlUsd)}</strong>
            </div>
            <div class="meta-row">
              <span>Yield mix</span>
              <strong>${rewardMixLabel(vault)}</strong>
            </div>
            <div class="meta-row">
              <span>Route status</span>
              <strong>${profile.routePreview?.ready ? 'Route pre-validated' : vault.isTransactional ? 'Deposit-ready' : 'Read-only'}</strong>
            </div>
            <div class="meta-row">
              <span>Source token</span>
              <strong>${profile.recommendedSourceToken?.symbol || vault.primaryAssetSymbol || 'Auto'}</strong>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderQuote() {
  const quote = state.quote;
  const token = getSelectedToken();
  const profile = getSelectedProfile();
  const vault = profile?.vault;

  if (!quote || !token || !vault) {
    elements.quoteSummary.className = 'quote-summary empty-state';
    elements.quoteSummary.textContent =
      'Connect a wallet or refresh the quote to see the route, fees, and expected vault shares.';
    elements.routeSteps.innerHTML = '';
    return;
  }

  const fees = (quote.estimate?.feeCosts || []).reduce((sum, item) => sum + Number(item.amountUSD || 0), 0);
  const gas = (quote.estimate?.gasCosts || []).reduce((sum, item) => sum + Number(item.amountUSD || 0), 0);
  const steps = quote.includedSteps || [];
  const fromChainName = state.discover.chainOptions.find((chain) => chain.chainId === state.selectedChainId)?.name;
  const selectedChip = profile ? `${profile.name} / ${profile.nameZh}` : 'Strategy selected';

  elements.quoteSummary.className = 'quote-summary';
  elements.quoteSummary.innerHTML = `
    <span class="selected-chip">${selectedChip}</span>
    <div class="quote-key-value">
      <span>Route</span>
      <strong>${token.symbol} on ${fromChainName} → ${vault.name} on ${vault.network}</strong>
    </div>
    <div class="quote-key-value">
      <span>Expected received</span>
      <strong>${formatCurrency(quote.estimate?.toAmountUSD || 0)}</strong>
    </div>
    <div class="quote-key-value">
      <span>Integrator + route fees</span>
      <strong>${formatCurrency(fees)}</strong>
    </div>
    <div class="quote-key-value">
      <span>Estimated gas</span>
      <strong>${formatCurrency(gas)}</strong>
    </div>
    <div class="quote-key-value">
      <span>Preview wallet</span>
      <strong>${state.walletAddress ? truncateAddress(state.walletAddress) : truncateAddress(state.previewAddress)}</strong>
    </div>
    <p>
      Human readout: we are taking <strong>${state.selectedAmount} ${token.symbol}</strong> from
      <strong>${fromChainName}</strong> and routing it into <strong>${vault.name}</strong>. Composer handles the plumbing,
      Pocket Yield handles the explanation layer.
    </p>
  `;

  elements.routeSteps.innerHTML = steps
    .map((step, index) => {
      const stepToChain = state.discover.chainOptions.find((chain) => chain.chainId === step.action?.toChainId)?.name || vault.network;
      return `
        <div class="step-card">
          <strong>Step ${index + 1} · ${step.toolDetails?.name || step.tool || 'Route step'}</strong>
          <p>
            ${step.action?.fromToken?.symbol || token.symbol} →
            ${step.action?.toToken?.symbol || vault.name}
            on ${stepToChain}
          </p>
        </div>
      `;
    })
    .join('');

  renderJudgeGrid();
}

function renderPortfolio() {
  if (!state.walletAddress) {
    elements.portfolioPanel.className = 'empty-state';
    elements.portfolioPanel.textContent =
      'After you connect a wallet, Pocket Yield will read your LI.FI Earn positions here.';
    return;
  }

  const positions = state.portfolio?.positions || [];
  if (!positions.length) {
    elements.portfolioPanel.className = 'empty-state';
    elements.portfolioPanel.textContent = 'No Earn positions were returned for this wallet yet.';
    return;
  }

  elements.portfolioPanel.className = 'portfolio-list';
  elements.portfolioPanel.innerHTML = positions
    .map(
      (position) => `
        <div class="position-card">
          <div class="position-row">
            <div>
              <strong>${position.asset?.name || position.asset?.symbol || 'Position'}</strong>
              <p>${position.protocolName} · Chain ${position.chainId}</p>
            </div>
            <div class="position-value">${formatCurrency(position.balanceUsd || 0)}</div>
          </div>
        </div>
      `
    )
    .join('');
}

function setBusy(busy, statusText = '') {
  state.busy = busy;
  elements.depositButton.disabled = busy;
  elements.previewButton.disabled = busy;
  elements.connectButton.disabled = busy;
  if (statusText) setWalletStatus(statusText, busy ? 'status-warn' : '');
}

async function loadPortfolio() {
  if (!state.walletAddress) return;
  try {
    state.portfolio = await callApi(`/api/portfolio?address=${state.walletAddress}`);
    renderPortfolio();
  } catch (error) {
    elements.portfolioPanel.className = 'empty-state status-danger';
    elements.portfolioPanel.textContent = error.message;
  }
}

async function refreshQuote() {
  const token = getSelectedToken();
  const profile = getSelectedProfile();
  const amount = parseUnits(state.selectedAmount, token?.decimals || 18);

  if (!token || !profile || !amount || amount === '0') {
    state.quote = null;
    renderQuote();
    return;
  }

  const params = new URLSearchParams({
    fromChain: String(state.selectedChainId),
    toChain: String(profile.vault.chainId),
    fromToken: token.address,
    toToken: profile.vault.address,
    fromAddress: state.walletAddress || state.previewAddress,
    toAddress: state.walletAddress || state.previewAddress,
    fromAmount: amount
  });

  try {
    setWalletStatus('Refreshing the Composer quote…', 'status-warn');
    state.quote = await callApi(`/api/quote?${params.toString()}`);
    renderQuote();
    if (state.walletAddress) {
      setWalletStatus(`Wallet connected: ${truncateAddress(state.walletAddress)}`, 'status-good');
    } else {
      setWalletStatus('Preview mode: quote built with a placeholder wallet. Connect to send.', 'status-warn');
    }
  } catch (error) {
    state.quote = null;
    renderQuote();
    setWalletStatus(error.message, 'status-danger');
  }
}

async function ensureWallet() {
  if (!window.ethereum) {
    throw new Error('No injected wallet found. Open this page in MetaMask, Rabby, or another EVM wallet browser.');
  }
  const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
  const [account] = accounts;
  if (!account) throw new Error('Wallet connection was cancelled.');
  state.walletAddress = account;
  const currentChainHex = await window.ethereum.request({ method: 'eth_chainId' });
  state.currentChainId = Number.parseInt(currentChainHex, 16);
  elements.connectButton.textContent = truncateAddress(account);
  setWalletStatus(`Wallet connected: ${truncateAddress(account)}`, 'status-good');
  await loadPortfolio();
  await refreshQuote();
}

async function ensureChain(chainId) {
  if (!window.ethereum) throw new Error('No injected wallet available.');
  const targetHex = `0x${Number(chainId).toString(16)}`;
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: targetHex }]
    });
  } catch (error) {
    if (error.code !== 4902) throw error;
    const chain = state.discover?.chainOptions?.find((item) => item.chainId === chainId);
    if (!chain) throw error;
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: targetHex,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: chain.rpcUrls,
          blockExplorerUrls: chain.blockExplorerUrls
        }
      ]
    });
  }
}

async function waitForReceipt(hash) {
  let receipt = null;
  while (!receipt) {
    receipt = await window.ethereum.request({
      method: 'eth_getTransactionReceipt',
      params: [hash]
    });
    if (!receipt) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
  return receipt;
}

async function readAllowance(tokenAddress, owner, spender) {
  const allowanceHex = await window.ethereum.request({
    method: 'eth_call',
    params: [
      {
        to: tokenAddress,
        data: encodeAllowance(owner, spender)
      },
      'latest'
    ]
  });
  return BigInt(allowanceHex);
}

async function maybeApprove(quote) {
  const token = getSelectedToken();
  const spender = quote.estimate?.approvalAddress;
  const amount = BigInt(quote.action?.fromAmount || '0');

  if (!token || token.isNative || token.address === ZERO_ADDRESS || !spender || amount === 0n) {
    return null;
  }

  const allowance = await readAllowance(token.address, state.walletAddress, spender);
  if (allowance >= amount) {
    return null;
  }

  setWalletStatus(`Approval needed for ${token.symbol}. Please confirm in your wallet.`, 'status-warn');
  const approvalHash = await window.ethereum.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: state.walletAddress,
        to: token.address,
        data: encodeApprove(spender, MAX_UINT256)
      }
    ]
  });
  await waitForReceipt(approvalHash);
  return approvalHash;
}

async function sendDeposit() {
  if (!state.walletAddress) {
    await ensureWallet();
  }
  if (!state.quote) {
    await refreshQuote();
  }
  if (!state.quote) throw new Error('Quote is not ready yet.');

  const tx = state.quote.transactionRequest;
  if (!tx) throw new Error('Composer did not return a transaction request.');

  await ensureChain(Number(tx.chainId || state.selectedChainId));
  await maybeApprove(state.quote);

  setWalletStatus('Sending the Composer transaction… confirm in your wallet.', 'status-warn');
  const txHash = await window.ethereum.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: state.walletAddress,
        to: tx.to,
        data: tx.data,
        value: tx.value || '0x0',
        gas: tx.gasLimit,
        gasPrice: tx.gasPrice
      }
    ]
  });

  state.txHash = txHash;
  setWalletStatus(`Transaction sent: ${truncateAddress(txHash)}`, 'status-good');
  await waitForReceipt(txHash);
  setWalletStatus(`Deposit confirmed: ${truncateAddress(txHash)}`, 'status-good');
  await loadPortfolio();
  await refreshQuote();
}

function bindEvents() {
  elements.profiles.addEventListener('click', (event) => {
    const button = event.target.closest('[data-profile]');
    if (!button) return;
    state.selectedProfileId = button.dataset.profile;
    alignInputsToProfile(getSelectedProfile());
    renderProfiles();
    renderChainSelect();
    renderTokenSelect();
    renderVaultStory();
    renderComparisonTable();
    refreshQuote();
  });

  elements.chainSelect.addEventListener('change', (event) => {
    state.selectedChainId = Number(event.target.value);
    renderTokenSelect();
    refreshQuote();
  });

  elements.tokenSelect.addEventListener('change', (event) => {
    state.selectedTokenAddress = event.target.value;
    refreshQuote();
  });

  elements.amountInput.addEventListener('input', (event) => {
    state.selectedAmount = event.target.value;
  });

  elements.amountInput.addEventListener('change', () => {
    refreshQuote();
  });

  elements.previewButton.addEventListener('click', async () => {
    try {
      setBusy(true, 'Refreshing quote…');
      state.selectedAmount = elements.amountInput.value;
      await refreshQuote();
    } finally {
      setBusy(false);
    }
  });

  elements.connectButton.addEventListener('click', async () => {
    try {
      setBusy(true, 'Connecting wallet…');
      await ensureWallet();
    } catch (error) {
      setWalletStatus(error.message, 'status-danger');
    } finally {
      setBusy(false);
    }
  });

  elements.depositButton.addEventListener('click', async () => {
    try {
      setBusy(true, 'Preparing approval and deposit flow…');
      state.selectedAmount = elements.amountInput.value;
      await sendDeposit();
    } catch (error) {
      setWalletStatus(error.message, 'status-danger');
    } finally {
      setBusy(false);
    }
  });

  if (window.ethereum) {
    window.ethereum.on('accountsChanged', async (accounts) => {
      state.walletAddress = accounts?.[0] || '';
      elements.connectButton.textContent = state.walletAddress ? truncateAddress(state.walletAddress) : 'Connect wallet';
      if (state.walletAddress) {
        setWalletStatus(`Wallet connected: ${truncateAddress(state.walletAddress)}`, 'status-good');
        await loadPortfolio();
        await refreshQuote();
      } else {
        state.portfolio = null;
        renderPortfolio();
        setWalletStatus('Wallet disconnected.', 'status-warn');
      }
    });

    window.ethereum.on('chainChanged', (chainIdHex) => {
      state.currentChainId = Number.parseInt(chainIdHex, 16);
    });
  }
}

async function init() {
  try {
    state.discover = await callApi('/api/discover');
    if (!getSelectedProfile() && state.discover.featuredProfiles?.length) {
      state.selectedProfileId = state.discover.featuredProfiles[0].id;
    }
    renderStats();
    renderProfiles();
    renderChainSelect();
    renderTokenSelect();
    renderVaultStory();
    renderShowcase();
    renderPortfolio();
    renderComparisonTable();
    renderJudgeGrid();
    bindEvents();
    alignInputsToProfile(getSelectedProfile());
    renderChainSelect();
    renderTokenSelect();
    await refreshQuote();
  } catch (error) {
    setWalletStatus(error.message, 'status-danger');
    elements.quoteSummary.className = 'quote-summary status-danger';
    elements.quoteSummary.textContent = error.message;
  }
}

init();
