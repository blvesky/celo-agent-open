// Track 4 — Altana Smart Agentic Wallets. IMPLEMENTED 2026-12-05.
//
// Hard requirements (SUBMIT-PACKAGE §4): act from a non-custodial Altana
// smart agentic wallet under a session key with a spend cap, a contract
// allowlist and an expiry — enforced onchain, revocable by the owner in
// one transaction.
//
// Implementation notes (docs.altana.network + docs.celo.org/build/agents/
// altana, verified 2026-12-05):
//   - Fully programmatic: @altananetwork/sdk (>=1.2.0) exports a CELO chain
//     config; no web flow or API key is involved. The admin signer here is
//     the agent wallet key, so the same key file controls the smart wallet.
//   - createWallet is counterfactual: the smart account activates on its
//     first execute/grant. Fund wallet.address before granting.
//   - KeyStore registration fees are paid in CELO by the smart wallet;
//     relay fees can be paid in a stablecoin it holds.
//   - The SDK auto-registers an ERC-8004 identity for a new wallet after
//     its first action; we set agentIdentity explicitly to this project's
//     name/link so the listing is ours, not the default.
//   - Tagging: our ERC-8021 suffix is appended to the call data inside the
//     signed intent (relayed-wallet pattern, BUILDERS.md); the relay does
//     not strip trailing call data.

import { encodeFunctionData, erc20Abi } from 'viem';
import { toDataSuffix } from '@celo/attribution-tags';
import {
  CELO,
  createClient,
  createPrivateKeySigner,
  signerFromPrivateKey,
} from '@altananetwork/sdk';
import { ATTRIBUTION_CODE, TOKENS } from '../config.js';

/**
 * Session policy granted to the agent's session key.
 * Sized to the faucet-funded test amounts: the session may call ONLY the
 * USD₮ contract, spend at most 0.05 USD₮ per day, and expires in 3 days
 * (before the 2026-12-07 deadline + review window close).
 */
export const SESSION_POLICY = {
  spendCapUsdtRaw: 50_000n, // 0.05 USD₮ per day
  contractAllowlist: [TOKENS.USDT],
  ttlSeconds: 3 * 24 * 60 * 60,
};

/**
 * Build the Altana client + admin signer.
 * The SDK signer needs the raw private key; loadAgentAccount() returns a
 * viem account that cannot reveal it, so the CLI script reads the key via
 * keystore-equivalent logic and passes it in. Library callers must pass
 * `privateKey` explicitly (it is never logged or persisted by this module).
 */
export function createAltanaClient({ privateKey }) {
  const client = createClient({
    chains: [CELO],
    agentIdentity: {
      name: 'Celo Agent Open',
      description:
        'Autonomous agent for the Celo "Agents Open for Business" hackathon (Loops House): stablecoin corridor payouts, x402 checkouts, session-key wallet payments.',
    },
  });
  const signer = signerFromPrivateKey(privateKey);
  return { client, signer };
}

/** Create (or derive) the smart agentic wallet owned by the admin signer. */
export async function createSmartWallet({ client, signer }) {
  const wallet = await client.createWallet({ signer });
  return wallet; // { address, ... } — counterfactual until first action
}

/**
 * Grant the session key under SESSION_POLICY.
 * Returns the session object; the caller MUST persist it (it contains the
 * session private key) outside the repository.
 */
export async function grantSessionKey({ client, signer, wallet }) {
  const session = await client.grantSession({
    wallet,
    signer,
    sessionSigner: createPrivateKeySigner(),
    permissions: {
      calls: SESSION_POLICY.contractAllowlist.map((to) => ({ to })),
      spend: [{ token: TOKENS.USDT, limit: SESSION_POLICY.spendCapUsdtRaw, period: 'day' }],
    },
    expiry: Math.floor(Date.now() / 1000) + SESSION_POLICY.ttlSeconds,
  });
  return session;
}

/**
 * Pay from the smart wallet under the session key: a USD₮ transfer call —
 * the only contract the session is allowlisted for. The attribution suffix
 * rides inside the call data.
 *
 * @param {bigint} amountRaw  USD₮ base units, within the daily cap
 * @param {string} to         recipient of the USD₮ transfer
 */
export async function payWithinSession({ client, session, amountRaw, to }) {
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: 'transfer',
    args: [to, amountRaw],
  });
  const taggedData = `${data}${toDataSuffix(ATTRIBUTION_CODE).slice(2)}`;
  return client.execute({
    session,
    calls: [{ to: TOKENS.USDT, data: taggedData, value: 0n }],
  });
}

/** Revoke the session key (owner, one transaction). */
export async function revokeSessionKey({ client, signer, wallet, session }) {
  return client.revokeSession({ wallet, signer, session });
}

/** The Altana pipeline, in order. */
export const ALTANA_FLOW = [
  'createSmartWallet: counterfactual Altana wallet, admin = agent wallet key',
  'fund: send CELO (KeyStore fees) + USD₮ (spend) from the agent wallet',
  'grantSessionKey: USD₮-only allowlist + 0.05 USD₮/day cap + 3-day expiry, onchain',
  'payWithinSession: session-signed USD₮ transfer, tag inside the intent',
  'revokeSessionKey: owner one-tx revoke (available; run only if required)',
  'record: wallet address + grant/execute tx hashes into README evidence table',
];
