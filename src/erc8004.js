// ERC-8004 agent identity: registration file + register() transaction builder.
//
// Flow per docs.celo.org/build-on-celo/build-with-ai/8004:
//   1. Publish a registration file (JSON) somewhere fetchable — an HTTPS URL,
//      IPFS, or a data: URI. Ours is agent-registration.json in this repo;
//      its raw GitHub URL is the agentURI (same approach as src/config.mjs).
//      buildRegistrationFile() below must stay in sync with that file —
//      the self-check asserts they are identical.
//   2. Call register(agentURI) on the Identity Registry FROM the agent
//      wallet — the sender owns the identity NFT and is published as the
//      agent's payment wallet.
//   3. Read the agentId from the Registered event on the receipt (never from
//      the simulate return value), then backfill registrations[] in the file.
//
// Registration is a hard requirement of every track we entered
// (SUBMIT-PACKAGE §4/§6.3). The register transaction must go through the
// tagged wallet client (src/wallet-client.js) so it carries the attribution
// suffix like every other transaction.

import { encodeFunctionData, decodeFunctionData } from 'viem';
import { AGENT_WALLET_ADDRESS, ATTRIBUTION_CODE, ERC8004 } from './config.js';
import { toDataSuffix } from '@celo/attribution-tags';

export const identityRegistryAbi = [
  {
    type: 'function',
    name: 'register',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'agentURI', type: 'string' }],
    outputs: [{ name: 'agentId', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'setAgentURI',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'agentId', type: 'uint256' },
      { name: 'newURI', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'event',
    name: 'Registered',
    inputs: [
      { name: 'agentId', type: 'uint256', indexed: true },
      { name: 'agentURI', type: 'string' },
      { name: 'owner', type: 'address', indexed: true },
    ],
  },
];

/**
 * Canonical location of the registration file (agent-registration.json in
 * this repository). This is the agentURI the register() call will carry.
 * Note: the file only becomes reachable at this URL once the repo state is
 * pushed to GitHub — registration must happen after that push.
 */
export const AGENT_REGISTRATION_FILE_URL =
  'https://raw.githubusercontent.com/blvesky/celo-agent-open/main/agent-registration.json';

/**
 * The ERC-8004 registration file for Celo Agent Open — kept byte-identical
 * in content to the committed agent-registration.json (self-check asserts
 * deep equality). `registrations` was empty until the register tx mined;
 * it now carries the mined agentId 10273 (tx
 * 0x996293be73e745d52c0672f0add1c82141d6cc0457efd944046f2550b8c94c13).
 */
export function buildRegistrationFile() {
  return {
    type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
    name: 'Celo Agent Open',
    description:
      "Celo Agent Open is an autonomous agent built for the Celo 'Agents Open for Business' hackathon (Loops House). From a single dedicated agent wallet on Celo mainnet it is designed to do real economic jobs for its named user: stablecoin corridor payouts (USD₮ converted on Textile FX into a local stablecoin, paid out to a recipient outside the team), online and onchain checkouts through Agent Vault and x402 pay-per-request payments, and smart agentic wallet payments under a session key with a spend cap, a contract allowlist, and an expiry. Every transaction the agent sends carries the project's Loops House attribution tag (ERC-8021) from the very first one. Executed onchain so far: this ERC-8004 registration and a settled x402 payment; the Textile FX conversion and the Altana session grant are implemented but not executed — status and evidence are documented in the repository README.",
    services: [
      {
        name: 'web',
        endpoint: 'https://github.com/blvesky/celo-agent-open',
      },
      {
        name: 'wallet',
        endpoint: `eip155:42220:${AGENT_WALLET_ADDRESS}`,
      },
    ],
    x402Support: true,
    active: true,
    supportedTrust: ['reputation'],
    registrations: [
      {
        agentRegistry: `eip155:42220:${ERC8004.mainnet.identityRegistry}`,
        agentId: 10273,
      },
    ],
  };
}

/** Encode the registration file as a data: URI usable as agentURI. */
export function registrationFileDataUri(file = buildRegistrationFile()) {
  const json = JSON.stringify(file);
  const base64 = Buffer.from(json, 'utf8').toString('base64');
  return `data:application/json;base64,${base64}`;
}

/**
 * Build (but do NOT send) the register() transaction for a network.
 *
 * Returns the unsigned request plus both calldata variants:
 * - `data`: the plain register(agentURI) calldata, as writeContract would
 *   produce it — this is what you pass to the tagged wallet client, whose
 *   extension appends the suffix at send time.
 * - `taggedData`: the final on-wire bytes (data + ERC-8021 suffix), for
 *   dry-run inspection and offline verification.
 */
export function buildRegisterRequest({ network = 'testnet', agentURI } = {}) {
  const registry = ERC8004[network]?.identityRegistry;
  if (!registry) throw new Error(`Unknown network "${network}"`);
  const uri = agentURI ?? AGENT_REGISTRATION_FILE_URL;
  const data = encodeFunctionData({
    abi: identityRegistryAbi,
    functionName: 'register',
    args: [uri],
  });
  const taggedData = `${data}${toDataSuffix(ATTRIBUTION_CODE).slice(2)}`;
  return {
    network,
    registry,
    from: AGENT_WALLET_ADDRESS,
    agentURI: uri,
    data,
    taggedData,
    // Unsigned request object, ready to hand to the tagged wallet client
    // (writeContract with the same abi/functionName/args is equivalent).
    request: {
      to: registry,
      value: 0n,
      data, // client extension appends the attribution suffix at send time
    },
  };
}

/** Decode register() calldata back to its args (dry-run verification). */
export function decodeRegisterCalldata(data) {
  const decoded = decodeFunctionData({ abi: identityRegistryAbi, data });
  return decoded; // { functionName: 'register', args: [agentURI] }
}
