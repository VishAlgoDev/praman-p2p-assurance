import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runP2pAssurance, buyTelegraphSignalViaEscrow } from '../lib/p2p.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(data, null, 2));
}

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'praman-p2p-assurance',
      useCases: ['#45-#48 Validator & Staking Effectiveness', '#49 Multi-RPC Head Consensus Quorum'],
      escrowKeyConfigured: Boolean(process.env.ANJOMAN_API_KEY),
      as_of: new Date().toISOString()
    });
  }

  if (url.pathname === '/api/verify') {
    const params = req.method === 'POST' ? await readJson(req).catch(() => ({})) : Object.fromEntries(url.searchParams.entries());
    const result = await runP2pAssurance(params);
    if (params.buyTelegraphSignal === true || params.buyTelegraphSignal === 'true') {
      result.telegraphEscrowReceipt = await buyTelegraphSignalViaEscrow({
        intent: params.telegraphIntent || 'VALIDATOR_PERFORMANCE_VERIFY_GENERAL',
        query: 'Verify Solana mainnet epoch and validator performance',
        params: { chain: 'solana' }
      });
    }
    return sendJson(res, 200, result);
  }

  if (url.pathname === '/api/telegraph-receipts') {
    const p = path.join(rootDir, 'data', 'escrow-receipts.json');
    if (fs.existsSync(p)) {
      return sendJson(res, 200, JSON.parse(fs.readFileSync(p, 'utf8')));
    }
    return sendJson(res, 200, { ok: true, receipts: [] });
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3949);
  http.createServer(async (req, res) => {
    const u = new URL(req.url || '/', 'http://localhost');
    if (u.pathname === '/' || u.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(rootDir, 'public', 'index.html'), 'utf8'));
    }
    return handler(req, res);
  }).listen(port, () => console.log(`P2P.org assurance verifier listening on :${port}`));
}
