import crypto from 'node:crypto';

const UA = { 'User-Agent': 'PramanP2PAssurance/1.0 (+https://github.com/VishAlgoDev/praman-p2p-assurance)' };

const CHAIN_RPCS = {
  ethereum: [
    'https://ethereum-rpc.publicnode.com',
    'https://eth.drpc.org',
    'https://1rpc.io/eth',
    'https://eth.llamarpc.com',
    'https://rpc.ankr.com/eth',
    'https://cloudflare-eth.com'
  ],
  sepolia: [
    'https://ethereum-sepolia-rpc.publicnode.com',
    'https://sepolia.drpc.org',
    'https://1rpc.io/sepolia',
    'https://sepolia.gateway.tenderly.co',
    'https://gateway.tenderly.co/public/sepolia',
    'https://rpc2.sepolia.org'
  ],
  base: [
    'https://base-rpc.publicnode.com',
    'https://mainnet.base.org',
    'https://1rpc.io/base',
    'https://base.drpc.org'
  ]
};

async function fetchJsonRpc(url, method, params = []) {
  const t0 = performance.now();
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...UA },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(3500)
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || 'RPC error');
  return { result: j.result, ms: Math.round(performance.now() - t0) };
}

export async function runMultiRpcQuorum(chain = 'sepolia') {
  const key = String(chain || 'sepolia').toLowerCase();
  const rpcs = CHAIN_RPCS[key] || CHAIN_RPCS.sepolia;
  const probes = await Promise.all(rpcs.map(async (url) => {
    try {
      const { result, ms } = await fetchJsonRpc(url, 'eth_blockNumber', []);
      const block = parseInt(result, 16);
      if (!Number.isFinite(block)) throw new Error('Invalid block hex');
      return { url, ok: true, blockNumber: block, latencyMs: ms };
    } catch (err) {
      return { url, ok: false, error: err.message };
    }
  }));
  const live = probes.filter(p => p.ok);
  const heads = live.map(p => p.blockNumber);
  const maxHead = heads.length ? Math.max(...heads) : null;
  const minHead = heads.length ? Math.min(...heads) : null;
  const headSpread = maxHead != null && minHead != null ? maxHead - minHead : null;
  const quorumMet = live.length >= 2 && headSpread !== null && headSpread <= 4;
  return {
    chain: key,
    rpcsChecked: rpcs.length,
    liveCount: live.length,
    consensusBlock: maxHead,
    headSpread,
    quorumMet,
    probes
  };
}

export async function fetchValidatorBeaconStatus(validatorIndex = '1') {
  const idx = String(validatorIndex || '1').replace(/\D/g, '') || '1';
  try {
    const r = await fetch(`https://beaconcha.in/api/v1/validator/${encodeURIComponent(idx)}`, { headers: UA, signal: AbortSignal.timeout(3500) });
    if (r.ok) {
      const j = await r.json();
      const d = Array.isArray(j?.data) ? j.data[0] : j?.data;
      if (d) {
        const balanceEth = Number(((Number(d.balance || 0)) / 1e9).toFixed(4));
        const effectiveEth = Number(((Number(d.effectivebalance || 0)) / 1e9).toFixed(4));
        return {
          ok: true,
          source: 'beaconcha.in mainnet v1 API',
          validatorIndex: Number(idx),
          status: d.status || 'unknown',
          slashed: Boolean(d.slashed),
          balanceEth,
          effectiveBalanceEth: effectiveEth
        };
      }
    }
  } catch {}
  return { ok: false, source: 'beaconcha.in unavailable', validatorIndex: Number(idx), status: 'unavailable', slashed: null, balanceEth: null };
}

export async function fetchSolanaEpochPerformance() {
  try {
    const [epRes, voteRes] = await Promise.all([
      fetchJsonRpc('https://api.mainnet-beta.solana.com', 'getEpochInfo', []),
      fetchJsonRpc('https://api.mainnet-beta.solana.com', 'getVoteAccounts', [{ commitment: 'confirmed' }])
    ]);
    const ep = epRes.result || {};
    const cur = (voteRes.result?.current || []).length;
    const del = (voteRes.result?.delinquent || []).length;
    return {
      ok: true,
      source: 'Solana Mainnet RPC',
      epoch: ep.epoch,
      absoluteSlot: ep.absoluteSlot,
      activeValidators: cur,
      delinquentValidators: del,
      activeSharePct: cur + del > 0 ? Number(((cur / (cur + del)) * 100).toFixed(2)) : null
    };
  } catch (err) {
    return { ok: false, source: 'Solana RPC unavailable', error: err.message };
  }
}

export async function runP2pAssurance(params = {}) {
  const chain = String(params.chain || 'sepolia').toLowerCase();
  const validatorIndex = String(params.validatorIndex || params.validator || '1');
  const minStakeEth = Number(params.minStakeEth ?? 32);

  const [rpcQuorum, ethValidator, solanaNetwork] = await Promise.all([
    runMultiRpcQuorum(chain),
    fetchValidatorBeaconStatus(validatorIndex),
    fetchSolanaEpochPerformance()
  ]);

  const ethStakeOk = ethValidator.ok ? (!ethValidator.slashed && Number(ethValidator.balanceEth) >= minStakeEth * 0.99) : null;
  const verdict = rpcQuorum.quorumMet && ethStakeOk !== false
    ? 'STAKE_AND_QUORUM_VERIFIED'
    : 'HOLD_FOR_MANUAL_REVIEW';

  const result = {
    ok: rpcQuorum.quorumMet,
    product: 'P2P.org Institutional Staking & RPC Quorum Verifier (#45-#49)',
    verdict,
    rpcQuorum,
    ethValidator,
    ethMeetsMinStake32Eth: ethStakeOk,
    solanaNetwork,
    timestamp: new Date().toISOString()
  };
  result.attestationSha256 = '0x' + crypto.createHash('sha256').update(JSON.stringify(result)).digest('hex');
  return result;
}

export async function buyTelegraphSignalViaEscrow({ query, intent, params = {} }) {
  const apiKey = process.env.ANJOMAN_API_KEY || '';
  if (!apiKey) {
    return { executed: false, reason: 'ANJOMAN_API_KEY not configured on server runtime.' };
  }
  try {
    const hasParams = params && Object.keys(params).length > 0;
    const payload = hasParams ? { intent, params } : { intent, query };
    const r = await fetch('https://backend.telegraphprotocol.com/engine/ask', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000)
    });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { executed: r.ok, httpStatus: r.status, response: json || text.slice(0, 500) };
  } catch (err) {
    return { executed: false, error: err.message };
  }
}
