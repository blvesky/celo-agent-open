// Track 4 minimal loop: Altana smart agentic wallet on Celo mainnet.
//   create wallet (admin = agent wallet key) -> fund it from the agent
//   wallet -> grant a scoped session key -> session pays within its limits.
//
// Usage:
//   node scripts/altana-loop.mjs [--fund-celo 0.05] [--fund-usdt 0.06]
//                                [--pay-usdt 0.01] [--dry-run]
//
// The session object (contains the session private key) is serialized to
// ~/workspace/tools/wallets/altana-session.json with mode 0600 — OUTSIDE
// this repository, never committed. The admin key is read from the agent
// key file in memory only and never printed.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { erc20Abi, formatUnits, parseEther, parseUnits } from 'viem';
import { serializeSession } from '@altananetwork/sdk';
import { KEY_FILE_PATH, TOKENS, AGENT_WALLET_ADDRESS } from '../src/config.js';
import { createReadClient, sendTaggedTransaction, writeTaggedContract } from '../src/wallet-client.js';
import {
  createAltanaClient,
  createSmartWallet,
  grantSessionKey,
  payWithinSession,
} from '../src/tracks/altana.js';

const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const fundCelo = arg('fund-celo', '0.05');
const fundUsdt = arg('fund-usdt', '0.06');
const payUsdt = arg('pay-usdt', '0.01');
const dryRun = args.includes('--dry-run');
const SESSION_FILE = `${homedir()}/workspace/tools/wallets/altana-session.json`;

function loadPrivateKey() {
  const raw = readFileSync(KEY_FILE_PATH, 'utf8');
  const m = raw.match(/0x[0-9a-fA-F]{64}/);
  if (!m) throw new Error('Agent key file does not contain a key-shaped token.');
  return m[0];
}

const { client, signer } = createAltanaClient({ privateKey: loadPrivateKey() });
const wallet = await createSmartWallet({ client, signer });
console.log(`Altana smart wallet: ${wallet.address}`);

const pc = createReadClient('mainnet');
const bal = async (addr) => ({
  celo: await pc.getBalance({ address: addr }),
  usdt: await pc.readContract({
    address: TOKENS.USDT, abi: erc20Abi, functionName: 'balanceOf', args: [addr],
  }),
});
const agentBal = await bal(AGENT_WALLET_ADDRESS);
const walletBal = await bal(wallet.address);
console.log(
  `Agent wallet: CELO=${formatUnits(agentBal.celo, 18)}, USD₮=${formatUnits(agentBal.usdt, 6)} | ` +
    `Smart wallet: CELO=${formatUnits(walletBal.celo, 18)}, USD₮=${formatUnits(walletBal.usdt, 6)}`,
);
if (dryRun) {
  console.log('Dry run: wallet derived, no transactions sent.');
  process.exit(0);
}

// --- Fund the smart wallet from the agent wallet (tagged txs). -------------
const feeCurrency = agentBal.celo === 0n ? TOKENS.USDT : undefined;
if (walletBal.celo < parseEther(fundCelo) && agentBal.celo > 0n) {
  const h = await sendTaggedTransaction({
    to: wallet.address, value: parseEther(fundCelo), ...(feeCurrency ? { feeCurrency } : {}),
  });
  await pc.waitForTransactionReceipt({ hash: h });
  console.log(`Funded ${fundCelo} CELO -> smart wallet: ${h}`);
}
if (walletBal.usdt < parseUnits(fundUsdt, 6) && agentBal.usdt > 0n) {
  const h = await writeTaggedContract({
    address: TOKENS.USDT, abi: erc20Abi, functionName: 'transfer',
    args: [wallet.address, parseUnits(fundUsdt, 6)],
    ...(feeCurrency ? { feeCurrency } : {}),
  });
  await pc.waitForTransactionReceipt({ hash: h });
  console.log(`Funded ${fundUsdt} USD₮ -> smart wallet: ${h}`);
}

// --- Grant the scoped session key. ------------------------------------------
console.log('Granting session key (USD₮-only allowlist, 0.05 USD₮/day cap, 3-day expiry) ...');
const grant = await grantSessionKey({ client, signer, wallet });
const session = grant.session ?? grant;
console.log(`Grant result status: ${grant.status ?? 'n/a'}`);
writeFileSync(SESSION_FILE, JSON.stringify(serializeSession(session)), { mode: 0o600 });
console.log(`Session serialized to ${SESSION_FILE} (0600, outside repo).`);

// --- Session pays within its limits. ----------------------------------------
console.log(`Session paying ${payUsdt} USD₮ from the smart wallet to the agent wallet ...`);
const result = await payWithinSession({
  client,
  session,
  amountRaw: parseUnits(payUsdt, 6),
  to: AGENT_WALLET_ADDRESS,
});
console.log(`Execute result: status=${result.status} tx=${result.transactionHash ?? result.hash ?? 'n/a'}`);

console.log('\nEVIDENCE');
console.log(JSON.stringify({
  smartWallet: wallet.address,
  grantStatus: grant.status ?? null,
  executeStatus: result.status ?? null,
  executeTx: result.transactionHash ?? result.hash ?? null,
}, null, 2));
