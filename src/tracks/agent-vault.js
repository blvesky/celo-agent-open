// Track 2 — Agent Vault: Online & Onchain Checkouts (Self). SKELETON.
//
// Hard requirements (SUBMIT-PACKAGE §4):
//   1. Use Agent Vault to sign in OR check out on a regular website
//      (official FAQ: sign-in alone satisfies the track; card checkout is
//      optional). The agent never sees a card number or password.
//   2. One x402 pay-per-request stablecoin payment.
//   Integration quality is 30% of this track's score.
//
// x402 attribution exception (SUBMIT-PACKAGE §6.2 step 4 + BUILDERS.md):
//   x402 settlements are submitted by the Celo facilitator, which does not
//   write ERC-8021 tags yet — so x402 payments carry NO tag and cannot be
//   fixed up afterwards. Instead: (a) the submission form registers the
//   PayTo address = agent wallet, and (b) our 402 responses declare our
//   builder code so the credit is picked up once the facilitator ships
//   Schema 2 tags.
//
// External prerequisites (cannot be done from this repo):
//   TODO(vault): open an Agent Vault account at agentvault.io and integrate
//     per docs.agentvault.io — account opening is a web flow (browser step),
//     blocked on that, not on code.
//   TODO(vault): the buy (usebuy.ai) small x402 purchase uses the faucet
//     USD₮ (0.10) — faucet claim is also a web form step, see §6.1.

/**
 * Build the payment requirements our side would present for an
 * x402-protected resource.
 *
 * TODO(x402): align the exact field set with the x402 protocol docs and the
 * Celo facilitator (api.x402.celo.org) before serving real 402 responses —
 * the shape below is a placeholder skeleton, not a verified protocol
 * encoding. Do not guess protocol fields into production.
 */
export function buildPaymentRequirements({ resource, amountUsdt }) {
  return {
    scheme: 'exact',
    network: 'celo',
    // PayTo MUST be the agent wallet — this is also what the submission
    // form registers for x402 credit (see header note).
    payTo: '0xaF63F7B980e8B5A7DF8d553fA4c72a0b2C4204AE',
    asset: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e', // USD₮ on Celo mainnet
    amount: amountUsdt,
    resource,
    // Builder-code declaration for 402 responses (§6.2 step 4).
    extensions: {
      'builder-code': 'celo_82f3c439feec', // TODO(x402): confirm extension key/format against x402 docs
    },
  };
}

/**
 * Perform one x402 pay-per-request payment as the buyer.
 *
 * TODO(x402): implement the buyer flow (parse 402 response → sign payment
 * with the agent wallet → retry request with payment header) against the
 * facilitator, after buildPaymentRequirements is verified. Signing goes
 * through src/keystore.js's account; the settlement itself is submitted by
 * the facilitator, so no attribution tag is involved (see header).
 */
export async function payPerRequest(_url) {
  throw new Error('TODO(x402): buyer flow not implemented yet — see module header.');
}

/**
 * Agent Vault sign-in on a regular website (the track's minimum bar).
 *
 * TODO(vault): wire the Agent Vault SDK/session once the account exists.
 * The integration must keep credentials inside Agent Vault — this codebase
 * never handles a card number or a site password.
 */
export async function agentVaultSignIn(_siteUrl) {
  throw new Error('TODO(vault): Agent Vault account + SDK integration pending (web account step).');
}

/** The Agent Vault pipeline, in order. */
export const AGENT_VAULT_FLOW = [
  'open Agent Vault account (TODO: web flow at agentvault.io)',
  'integrate Agent Vault per docs.agentvault.io (TODO)',
  'agentVaultSignIn: sign in on a regular website via Agent Vault (TODO)',
  'payPerRequest: one x402 stablecoin payment, PayTo = agent wallet (TODO)',
  'record: register PayTo in submission form; evidence into README (TODO at submit time)',
];
