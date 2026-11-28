// Central constants for Celo Agent Open.
//
// The attribution code below is the code issued to this project at Loops
// House enrollment for the "Agents Open for Business" hackathon. Per the
// official Celo attribution guide (github.com/celo-org/attribution-tags,
// BUILDERS.md): "If a program assigned you a code, it must be in the suffix.
// Leaderboards and reward programs only credit the assigned code."
// Do NOT replace it with a hostname- or repo-derived code — a derived code
// is a different value and would silently credit nobody.

export const AGENT_ADDRESS = '0xaF63F7B980e8B5A7DF8d553fA4c72a0b2C4204AE';

export const ATTRIBUTION_CODE = 'celo_82f3c439feec';

// Startup assertion: the code in the client must be the issued code, verbatim.
if (!/^[a-z0-9_]{1,32}$/.test(ATTRIBUTION_CODE)) {
  throw new Error(`Attribution code has an invalid format: ${ATTRIBUTION_CODE}`);
}
if (ATTRIBUTION_CODE !== 'celo_82f3c439feec') {
  throw new Error(
    'Attribution code does not match the code issued at enrollment (celo_82f3c439feec). Refusing to start.'
  );
}

export const RPC_URL = process.env.CELO_RPC_URL || 'https://forno.celo.org';

// Celo mainnet USDT (USD₮), from the hackathon Resources list.
export const USDT_ADDRESS = '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e';

// ERC-8004 Identity Registry on Celo mainnet.
// Source: docs.celo.org/build-on-celo/build-with-ai/8004 (Contract deployments)
// and github.com/erc-8004/erc-8004-contracts (Celo Mainnet addresses).
export const IDENTITY_REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';
export const REPUTATION_REGISTRY = '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63';

// The agent registration file lives in this repository; its raw URL is the
// agentURI registered on-chain. After registration, the file is updated in
// place with the issued agentId (the URI itself does not change).
export const AGENT_REGISTRATION_URI =
  'https://raw.githubusercontent.com/blvesky/celo-agent-open/main/agent-registration.json';
