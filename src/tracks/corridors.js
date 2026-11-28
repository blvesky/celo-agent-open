// Track 1 — Stablecoin Corridors (Textile FX). SKELETON.
//
// Hard requirements (SUBMIT-PACKAGE §4):
//   1. At least one tagged Textile FX conversion inside a listed corridor
//      (USD₮ ↔ cNGN / IDRX / wARS / wBRL / wMXN / wCOP), used by the product
//      flow — arbitrage, self-trading and market-making on Textile don't count.
//   2. The converted local stablecoin is paid out to a recipient OUTSIDE the
//      team.
//   3. ERC-8004 identity (see src/erc8004.js).
// Both the conversion and the payout must be visible on Celoscan and carry
// the attribution tag (automatic when sent via src/wallet-client.js).
//
// Minimal loop (SUBMIT-PACKAGE §6.4.1):
//   RFQ quote (wallet only, no API key) → send swap with the quote's calldata
//   → transfer the received local stablecoin to the external recipient →
//   record tx hashes + tag verification in the repo README evidence table.

import { erc20Abi } from 'viem';
import { TOKENS, TEXTILE_LIMIT_ORDER_REACTOR } from '../config.js';
import { writeTaggedContract } from '../wallet-client.js';

/** Corridor tokens this skeleton is wired for (addresses in config.js). */
export const SUPPORTED_LOCAL_STABLES = {
  IDRX: TOKENS.IDRX,
  cNGN: TOKENS.cNGN,
  // TODO(corridors): add wARS / wBRL / wMXN / wCOP addresses from the event
  // resources before quoting those corridors; only IDRX/cNGN are verified
  // in config today.
};

/**
 * Step 1 — request an RFQ quote from Textile FX.
 *
 * TODO(corridors): implement against the Textile FX RFQ endpoint.
 *   - Wallet-only flow needs no API key.
 *   - If an API key is ever used, attribution must be disabled on their side
 *     (includeAttribution off) so ONLY our own tag rides the swap calldata —
 *     a second, foreign tag would credit someone else.
 *   - Validate the returned quote: pair must be USD₮ → a listed corridor
 *     token, amounts and expiry recorded for the evidence table.
 */
export async function requestQuote({ toToken, amountIn }) {
  throw new Error(
    `TODO(corridors): Textile FX RFQ not implemented yet (asked ${amountIn} USD₮ -> ${toToken}).`,
  );
}

/**
 * Step 2 — execute the swap from a quote.
 *
 * The quote returns ready calldata (transactions.swap.data in the API
 * shape). Send it to the Textile LimitOrderReactor through the tagged
 * wallet client — the client appends our attribution suffix at send time,
 * which is how the "append the tag to the swap data" rule (§6.4.1) is
 * satisfied in this codebase. Do NOT hand-append a suffix here.
 *
 * TODO(corridors): map the real RFQ response shape onto { to, data, value }
 * once requestQuote is implemented; the reactor address below is from the
 * event resources and must be re-verified against the quote response.
 */
export async function executeSwap(quote) {
  if (!quote?.data) {
    throw new Error('TODO(corridors): executeSwap needs quote calldata from requestQuote first.');
  }
  const { sendTaggedTransaction } = await import('../wallet-client.js');
  return sendTaggedTransaction({
    to: quote.to ?? TEXTILE_LIMIT_ORDER_REACTOR,
    data: quote.data,
    value: quote.value ?? 0n,
  });
}

/**
 * Step 3 — pay the converted local stablecoin out to an external recipient.
 * This part is fully implemented: an ERC-20 transfer through the tagged
 * client. It becomes usable as soon as the wallet holds the local stable
 * (i.e. after a real swap) — nothing in this build calls it.
 *
 * @param {string} tokenSymbol  key of SUPPORTED_LOCAL_STABLES
 * @param {string} recipient    address OUTSIDE the team (track rule)
 * @param {bigint} amount       token base units
 */
export async function payoutLocalStable({ tokenSymbol, recipient, amount }) {
  const token = SUPPORTED_LOCAL_STABLES[tokenSymbol];
  if (!token) throw new Error(`Unsupported corridor token "${tokenSymbol}".`);
  // TODO(corridors): before the first real payout, fix the named external
  // recipient (a real user, per the track's "named user, real work" scoring)
  // and record their address + the payout tx in the README evidence table.
  return writeTaggedContract({
    address: token,
    abi: erc20Abi,
    functionName: 'transfer',
    args: [recipient, amount],
  });
}

/** The corridor pipeline, in order — used by self-checks and the README. */
export const CORRIDOR_FLOW = [
  'requestQuote: Textile FX RFQ, USD₮ -> local stable (TODO: external API)',
  'executeSwap: send quote calldata via tagged client (tag appended by client)',
  'payoutLocalStable: ERC-20 transfer to an external recipient (implemented)',
  'record: tx hashes + verifyTx tag check into README evidence table (TODO at send time)',
];
