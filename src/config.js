// Central configuration for Celo Agent Open.
//
// Single source of truth for: the agent wallet, the Loops-issued ERC-8021
// attribution code, chain definitions and contract addresses.
// Sources are cited inline; everything here was verified against first-party
// docs on 2026-11-28 (see the project BUILD-LOG).

import { homedir } from 'node:os';
import { join } from 'node:path';
import { celo, celoSepolia } from 'viem/chains';

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------

/** Dedicated agent wallet. Loops scoring is bound to this address; never swap. */
export const AGENT_WALLET_ADDRESS = '0xaF63F7B980e8B5A7DF8d553fA4c72a0b2C4204AE';

/**
 * Attribution code issued at Loops House enrollment.
 *
 * This value MUST be used verbatim. Per celo-org/attribution-tags BUILDERS.md,
 * a program-assigned code is a different value from anything codeFromHostname /
 * codeFromRepo would derive — transactions tagged with a derived value look
 * correct on-chain but are silently never credited. Do NOT "fix" this constant
 * by deriving it from the repo name.
 */
export const ATTRIBUTION_CODE = 'celo_82f3c439feec';

/** The exact value enrollment issued; asserted against at startup. */
const ISSUED_ATTRIBUTION_CODE = 'celo_82f3c439feec';

/**
 * Fail fast if the code in this file ever drifts from the issued value
 * (typo, stale copy from another registration, hostname-derived substitute).
 */
export function assertAttributionCode() {
  if (ATTRIBUTION_CODE !== ISSUED_ATTRIBUTION_CODE) {
    throw new Error(
      `Attribution code mismatch: config has "${ATTRIBUTION_CODE}", ` +
        `enrollment issued "${ISSUED_ATTRIBUTION_CODE}". Refusing to continue — ` +
        'transactions tagged with the wrong code are never credited.',
    );
  }
  return ATTRIBUTION_CODE;
}

/**
 * Local key file for the agent wallet. Read only by local programs via
 * src/keystore.js. Never commit, print, or log its contents.
 * Override with CELO_AGENT_KEY_FILE if the file ever moves.
 */
export const KEY_FILE_PATH =
  process.env.CELO_AGENT_KEY_FILE ??
  join(homedir(), 'workspace', 'tools', 'wallets', 'celo-agent-wallet.txt');

// ---------------------------------------------------------------------------
// Chains
// ---------------------------------------------------------------------------

export const CHAINS = {
  /** Celo mainnet (42220). All contest activity happens here. */
  mainnet: celo,
  /**
   * Celo Sepolia (11142220) — the current official Celo testnet per
   * docs.celo.org (Alfajores 44787 is the pre-L2 legacy testnet and is no
   * longer where the ERC-8004 registries are documented).
   */
  testnet: celoSepolia,
};

// ---------------------------------------------------------------------------
// Contracts
// ---------------------------------------------------------------------------

/**
 * ERC-8004 registries.
 * Source: docs.celo.org/build-on-celo/build-with-ai/8004 — "Contract deployments".
 */
export const ERC8004 = {
  mainnet: {
    identityRegistry: '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432',
    reputationRegistry: '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63',
  },
  testnet: {
    identityRegistry: '0x8004A818BFB912233c491871b3d84c89A494BD9e',
    reputationRegistry: '0x8004B663056A597Dffe9eCcC1965A193B7388713',
  },
};

/**
 * Tokens / contracts named in the hackathon resources
 * (Loops House event page, via SUBMIT-PACKAGE §6.4). Re-verify on Celoscan
 * before the first real transaction.
 */
export const TOKENS = {
  /** USD₮ on Celo mainnet. */
  USDT: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e',
  /** IDRX (Indonesian rupiah stablecoin). */
  IDRX: '0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22',
  /** cNGN (Nigerian naira stablecoin). */
  cNGN: '0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f',
};

/** Textile FX LimitOrderReactor (corridor swaps), from the event resources. */
export const TEXTILE_LIMIT_ORDER_REACTOR = '0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3';

/** Corridors listed in the Track 1 rules: USD₮ ↔ one of these local stables. */
export const CORRIDOR_TARGETS = ['cNGN', 'IDRX', 'wARS', 'wBRL', 'wMXN', 'wCOP'];
