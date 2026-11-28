// Loads the agent wallet's private key from its local key file.
//
// Safety contract:
// - The key is extracted in memory only. It is never printed, logged,
//   returned in an error message, or written anywhere else.
// - The derived address is asserted against the enrolled agent wallet
//   address, so a wrong/stale key file fails loudly instead of silently
//   operating a different wallet (which Loops would never credit).

import { readFileSync } from 'node:fs';
import { privateKeyToAccount } from 'viem/accounts';
import { AGENT_WALLET_ADDRESS, KEY_FILE_PATH } from './config.js';

let cachedAccount = null;

/**
 * Returns the viem account for the agent wallet.
 * The key file is a small labelled text file containing one 0x-prefixed
 * 64-hex token (the key) and the wallet address; we extract the key token
 * by shape, not by line position.
 */
export function loadAgentAccount() {
  if (cachedAccount) return cachedAccount;

  let raw;
  try {
    raw = readFileSync(KEY_FILE_PATH, 'utf8');
  } catch {
    throw new Error(`Agent key file not readable at ${KEY_FILE_PATH}`);
  }

  const match = raw.match(/0x[0-9a-fA-F]{64}/);
  if (!match) {
    throw new Error('Agent key file does not contain a key-shaped token.');
  }

  const account = privateKeyToAccount(match[0]);
  if (account.address.toLowerCase() !== AGENT_WALLET_ADDRESS.toLowerCase()) {
    // Deliberately do not include either key material or the derived
    // address beyond the expected one — just fail.
    throw new Error(
      `Key file derives a different address than the enrolled agent wallet ${AGENT_WALLET_ADDRESS}. Refusing to continue.`,
    );
  }

  cachedAccount = account;
  return account;
}
