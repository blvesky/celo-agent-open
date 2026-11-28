// Track 4 — Altana Smart Agentic Wallets (Altana). SKELETON.
//
// Hard requirements (SUBMIT-PACKAGE §4):
//   Act from a non-custodial Altana smart agentic wallet under a session key
//   with: a spend cap, a contract allowlist, and an expiry — enforced
//   onchain, revocable by the owner in one transaction. Paying for x402
//   requests within the session limits is in scope for this track.
//
// How tagging works here (BUILDERS.md, "Relayed wallets"): Altana-style
// wallets sign an intent and a relay submits it; our ERC-8021 suffix rides
// on the call inside the signed intent and the relay does not strip it.
// verifyTx can decode the intent afterwards and credits the signing wallet.
//
// External prerequisites (cannot be done from this repo):
//   TODO(altana): register on Altana Keystore and create the smart agentic
//     wallet per docs.altana.network — web flow (browser step).
//   TODO(altana): confirm the session-key grant/revoke call shapes against
//     docs.altana.network before implementing; do not guess ABIs.

/**
 * Session-key policy for the agent's Altana wallet.
 * These are the limits the owner grants; enforcement is onchain by the
 * wallet, this object is only our side's record of what was granted.
 *
 * TODO(altana): fill in real values when the wallet exists — the spend cap
 * should be sized to the faucet-funded test amounts first (0.10 USD₮ x402
 * purchase), not to any production amount.
 */
export const SESSION_POLICY = {
  // TODO(altana): spend cap in USD₮ base units (6 decimals), set at grant time.
  spendCapUsdt: null,
  // TODO(altana): contract allowlist — start from the contracts this project
  // actually calls (Textile reactor, corridor tokens, ERC-8004 registry).
  contractAllowlist: [],
  // TODO(altana): expiry (unix seconds) — keep short during the build window.
  expiresAt: null,
};

/**
 * Grant a session key under SESSION_POLICY.
 * TODO(altana): implement against the Altana wallet's session-key API/ABI
 * once the wallet exists (docs.altana.network). The grant transaction is
 * sent by the OWNER wallet, not by the agent wallet.
 */
export async function grantSessionKey(_policy = SESSION_POLICY) {
  throw new Error('TODO(altana): session-key grant not implemented — Altana wallet not created yet.');
}

/**
 * Revoke the session key (owner, one transaction).
 * TODO(altana): implement alongside grantSessionKey.
 */
export async function revokeSessionKey() {
  throw new Error('TODO(altana): session-key revoke not implemented — Altana wallet not created yet.');
}

/**
 * Pay from the Altana wallet within session limits (e.g. an x402 request).
 * Calls are tagged as usual — the suffix sits inside the signed intent and
 * survives relaying (see header).
 * TODO(altana): implement once the wallet + session key exist.
 */
export async function payWithinSession(_payment) {
  throw new Error('TODO(altana): session payment not implemented — Altana wallet not created yet.');
}

/** The Altana pipeline, in order. */
export const ALTANA_FLOW = [
  'create Altana smart agentic wallet via Keystore (TODO: web flow, docs.altana.network)',
  'grantSessionKey: cap + allowlist + expiry, enforced onchain (TODO)',
  'payWithinSession: pay within limits, tag inside signed intent (TODO)',
  'revokeSessionKey: owner one-tx revoke, demonstrated for evidence (TODO)',
  'record: wallet address + session tx hashes into README evidence table (TODO at send time)',
];
