import assert from 'node:assert/strict';
import test from 'node:test';
import { runP2pAssurance } from '../lib/p2p.mjs';

test('P2P.org multi-RPC quorum reaches consensus across Sepolia nodes and checks Solana epoch', async () => {
  const res = await runP2pAssurance({ chain: 'sepolia', validatorIndex: '1' });
  assert.equal(res.rpcQuorum.quorumMet, true);
  assert.ok(res.rpcQuorum.liveCount >= 2);
  assert.ok(res.rpcQuorum.consensusBlock > 5000000);
  assert.equal(res.solanaNetwork.ok, true);
  assert.match(res.attestationSha256, /^0x[a-f0-9]{64}$/);
});
