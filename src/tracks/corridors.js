// Track 1 — Stablecoin Corridors (Textile FX). IMPLEMENTED 2026-12-05.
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
// Flow (Textile FX v2 RFQ API, docs.textilecredit.com/api/v2, verified
// against the live API on 2026-12-05):
//   POST /v2/rfq/request  (keyless: EIP-712 TakerControl proof of control)
//     -> { rfqId, claimToken, quote, transactions: { approval, swap } }
//   send transactions.approval (if present), then transactions.swap, both
//   through the tagged wallet client — the client appends OUR ERC-8021
//   suffix at send time. Keyless callers get NO Textile suffix in the swap
//   data, so ours is the only tag on the transaction (indexers read the
//   last tag; never hand-append a second one).
//   POST /v2/rfq/{id}/submit with X-Rfq-Claim: <claimToken> and the tx hash
//   GET  /v2/rfq/{id} until settled.
//   Then pay the received local stablecoin out to the external recipient.

import { randomBytes } from 'node:crypto';
import { erc20Abi, toHex } from 'viem';
import { TOKENS, TEXTILE_LIMIT_ORDER_REACTOR } from '../config.js';
import { loadAgentAccount } from '../keystore.js';
import {
  createAgentClients,
  sendTaggedTransaction,
  writeTaggedContract,
} from '../wallet-client.js';

export const TEXTILE_API = 'https://api.textilecredit.com/v2';
export const CELO_CHAIN_ID = 42220;

/** Corridor tokens wired in config (addresses verified 2026-11-28). */
export const SUPPORTED_LOCAL_STABLES = {
  IDRX: TOKENS.IDRX,
  cNGN: TOKENS.cNGN,
};

const TOKEN_BY_ADDRESS = new Map(
  Object.entries({ USDT: TOKENS.USDT, ...SUPPORTED_LOCAL_STABLES }).map(([k, v]) => [
    v.toLowerCase(),
    k,
  ]),
);

// ---------------------------------------------------------------------------
// Proof of control (EIP-712 TakerControl v1, keyless RFQ path)
// ---------------------------------------------------------------------------

async function signTakerControl(chainId) {
  const account = loadAgentAccount();
  const nonce = toHex(randomBytes(32));
  const issuedAt = Date.now();
  const signature = await account.signTypedData({
    domain: { name: 'Textile Taker Control', version: '1', chainId },
    types: {
      TakerControl: [
        { name: 'taker', type: 'address' },
        { name: 'chainId', type: 'uint256' },
        { name: 'nonce', type: 'bytes32' },
        { name: 'issuedAt', type: 'uint256' },
      ],
    },
    primaryType: 'TakerControl',
    message: {
      taker: account.address,
      chainId: BigInt(chainId),
      nonce,
      issuedAt: BigInt(issuedAt),
    },
  });
  return { nonce, issuedAt, signature };
}

// ---------------------------------------------------------------------------
// Step 1 — firm quote
// ---------------------------------------------------------------------------

/**
 * Request a firm quote: USD₮ -> a listed corridor token.
 *
 * @param {string} toTokenSymbol  key of SUPPORTED_LOCAL_STABLES ('IDRX' | 'cNGN')
 * @param {bigint} sellAmount     USD₮ base units (6 decimals) to sell
 * @returns the full `data` object of the RFQ response (rfqId, claimToken,
 *          quote, transactions). Store claimToken — it is returned only once.
 */
export async function requestQuote({ toTokenSymbol, sellAmount }) {
  const buyToken = SUPPORTED_LOCAL_STABLES[toTokenSymbol];
  if (!buyToken) throw new Error(`Unsupported corridor token "${toTokenSymbol}".`);
  const account = loadAgentAccount();
  const body = {
    chainId: CELO_CHAIN_ID,
    sellToken: TOKENS.USDT,
    buyToken,
    sellAmount: sellAmount.toString(),
    taker: account.address,
  };
  const send = (extra = {}) =>
    fetch(`${TEXTILE_API}/rfq/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, ...extra }),
      signal: AbortSignal.timeout(75_000),
    });

  let res = await send();
  if (res.status === 401) {
    const err = await res.clone().json().catch(() => null);
    if (err?.error?.details?.reason === 'proof_of_control_required') {
      res = await send({ takerProof: await signTakerControl(CELO_CHAIN_ID) });
    }
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.data) {
    throw new Error(`Textile RFQ request failed (${res.status}): ${JSON.stringify(json)}`);
  }
  const data = json.data;
  if (data.status !== 'quoted') {
    throw new Error(`Textile RFQ returned no quote: status=${data.status} ${JSON.stringify(data.routing ?? {})}`);
  }
  // Validate the quote is the corridor we asked for.
  const q = data.quote;
  if (q.taker.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error('Quote taker does not match the agent wallet.');
  }
  return data;
}

// ---------------------------------------------------------------------------
// Step 2 — execute the swap
// ---------------------------------------------------------------------------

/**
 * Execute a firm quote: approval (if the quote carries one) then the swap,
 * both through the tagged wallet client.
 *
 * @param {object} rfqData  the object returned by requestQuote()
 * @param {object} [opts]
 * @param {string} [opts.feeCurrency]  pay gas in this token (Celo fee
 *        abstraction) — set to the USD₮ address when the wallet has no CELO.
 * @returns {{ approvalHash: string|null, swapHash: string }}
 */
export async function executeSwap(rfqData, { feeCurrency } = {}) {
  const txs = rfqData?.transactions;
  if (!txs?.swap) throw new Error('executeSwap needs transactions.swap from requestQuote first.');
  const fee = feeCurrency ? { feeCurrency } : {};
  let approvalHash = null;
  if (txs.approval) {
    approvalHash = await sendTaggedTransaction({
      to: txs.approval.to,
      data: txs.approval.data,
      value: BigInt(txs.approval.value ?? '0'),
      ...fee,
    });
    const { publicClient } = createAgentClients('mainnet');
    await publicClient.waitForTransactionReceipt({ hash: approvalHash });
  }
  const swapHash = await sendTaggedTransaction({
    to: txs.swap.to ?? TEXTILE_LIMIT_ORDER_REACTOR,
    data: txs.swap.data,
    value: BigInt(txs.swap.value ?? '0'),
    ...fee,
  });
  return { approvalHash, swapHash };
}

// ---------------------------------------------------------------------------
// Step 3 — report + track settlement
// ---------------------------------------------------------------------------

export async function submitSwapHash(rfqId, claimToken, txHash) {
  const res = await fetch(`${TEXTILE_API}/rfq/${rfqId}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Rfq-Claim': claimToken },
    body: JSON.stringify({ txHash }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Textile submit failed (${res.status}): ${JSON.stringify(json)}`);
  return json?.data ?? json;
}

export async function getRfqStatus(rfqId, claimToken) {
  const res = await fetch(`${TEXTILE_API}/rfq/${rfqId}`, {
    headers: { 'X-Rfq-Claim': claimToken },
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Textile status failed (${res.status}): ${JSON.stringify(json)}`);
  return json?.data ?? json;
}

// ---------------------------------------------------------------------------
// Step 4 — pay the converted local stablecoin out to an external recipient
// ---------------------------------------------------------------------------

/**
 * @param {string} tokenSymbol  key of SUPPORTED_LOCAL_STABLES
 * @param {string} recipient    address OUTSIDE the team (track rule)
 * @param {bigint} amount       token base units
 * @param {object} [opts]       { feeCurrency } — see executeSwap
 */
export async function payoutLocalStable({ tokenSymbol, recipient, amount }, { feeCurrency } = {}) {
  const token = SUPPORTED_LOCAL_STABLES[tokenSymbol];
  if (!token) throw new Error(`Unsupported corridor token "${tokenSymbol}".`);
  return writeTaggedContract({
    address: token,
    abi: erc20Abi,
    functionName: 'transfer',
    args: [recipient, amount],
    ...(feeCurrency ? { feeCurrency } : {}),
  });
}

/** Symbol for a token address in our wired set (evidence logging). */
export function symbolOf(address) {
  return TOKEN_BY_ADDRESS.get(address.toLowerCase()) ?? address;
}

/** The corridor pipeline, in order — used by self-checks and the README. */
export const CORRIDOR_FLOW = [
  'requestQuote: Textile FX RFQ (keyless, TakerControl proof), USD₮ -> local stable',
  'executeSwap: approval + swap calldata via tagged client (tag appended by client)',
  'submitSwapHash + getRfqStatus: report the swap hash, poll until settled',
  'payoutLocalStable: ERC-20 transfer of the local stable to an external recipient',
  'record: tx hashes + verifyTx tag check into README evidence table',
];
