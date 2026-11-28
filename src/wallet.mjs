// The single wallet-client factory for this project.
//
// Every transaction the agent sends must go through the client built here:
// it is extended once, at construction time, with the ERC-8021 attribution
// suffix for the program-issued code (see src/config.mjs). Per the official
// guide, attaching the suffix where the client is built — not at each call
// site — is what guarantees no transaction ever leaves untagged.
//
// The private key is read at runtime from a local key file that lives
// OUTSIDE this repository. The key is never printed, logged, or committed.

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { celo } from 'viem/chains';
import { withAttribution } from '@celo/attribution-tags';
import { AGENT_ADDRESS, ATTRIBUTION_CODE, RPC_URL } from './config.mjs';

const DEFAULT_KEY_FILE = `${homedir()}/workspace/tools/wallets/celo-agent-wallet.txt`;

function loadPrivateKey() {
  const path = process.env.CELO_AGENT_KEY_FILE || DEFAULT_KEY_FILE;
  const raw = readFileSync(path, 'utf8').trim();

  let candidate = null;
  if (raw.startsWith('{')) {
    // JSON key file: pick the first recognised private-key field.
    const parsed = JSON.parse(raw);
    for (const field of ['privateKey', 'private_key', 'key', 'pk', 'secretKey']) {
      if (typeof parsed[field] === 'string') {
        candidate = parsed[field].trim();
        break;
      }
    }
  } else {
    // Labelled text key file (e.g. lines like "Address: 0x…" /
    // "Private key: 0x…"): prefer a 32-byte hex token on a line labelled
    // "private"; fall back to any standalone 32-byte hex token in the file.
    const HEX64 = /(?<![0-9a-fA-F])(0x[0-9a-fA-F]{64}|[0-9a-fA-F]{64})(?![0-9a-fA-F])/;
    const privateLine = raw.split(/\r?\n/).find((line) => /private/i.test(line));
    candidate = (privateLine && privateLine.match(HEX64)?.[1]) || raw.match(HEX64)?.[1] || raw;
  }

  const hex = candidate.startsWith('0x') ? candidate : `0x${candidate}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('Key file does not contain a recognisable 32-byte private key.');
  }
  return hex;
}

export function getAccount() {
  const account = privateKeyToAccount(loadPrivateKey());
  if (account.address.toLowerCase() !== AGENT_ADDRESS.toLowerCase()) {
    throw new Error(
      `Key file derives ${account.address}, which is not the registered agent wallet ${AGENT_ADDRESS}. Refusing to continue.`
    );
  }
  return account;
}

export function getPublicClient() {
  return createPublicClient({ chain: celo, transport: http(RPC_URL) });
}

// The one and only wallet client. All sends in this repo use it.
export function getWalletClient() {
  return createWalletClient({
    account: getAccount(),
    chain: celo,
    transport: http(RPC_URL),
  }).extend(withAttribution(ATTRIBUTION_CODE));
}
