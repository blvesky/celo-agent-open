// Offline self-check suite. No transaction is ever broadcast:
// - wallet-client sends run against a fake transport that captures the
//   signed raw transaction instead of submitting it;
// - the ERC-8004 builder is verified by encode/decode round-trips;
// - the key file is only read locally to confirm it derives the enrolled
//   agent address (a boolean — key material is never printed).
//
// Exit code is non-zero if any check fails.

import { readFileSync } from 'node:fs';
import { custom, parseTransaction, numberToHex, encodeFunctionData, erc20Abi } from 'viem';
import { toDataSuffix, fromDataSuffix } from '@celo/attribution-tags';
import {
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_CODE,
  ERC8004,
  TOKENS,
  assertAttributionCode,
} from '../src/config.js';
import { loadAgentAccount } from '../src/keystore.js';
import { createAgentClients, buildAndSignTransactionOffline } from '../src/wallet-client.js';
import {
  buildRegistrationFile,
  buildRegisterRequest,
  decodeRegisterCalldata,
} from '../src/erc8004.js';
import { CORRIDOR_FLOW, SUPPORTED_LOCAL_STABLES } from '../src/tracks/corridors.js';
import { AGENT_VAULT_FLOW, buildPaymentRequirements } from '../src/tracks/agent-vault.js';
import { ALTANA_FLOW } from '../src/tracks/altana.js';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

// --- 1. Attribution code assertion -----------------------------------------
try {
  check('attribution code matches the enrollment-issued value', assertAttributionCode() === 'celo_82f3c439feec');
} catch (e) {
  check('attribution code matches the enrollment-issued value', false, e.message);
}

// --- 2. Suffix encode/decode round-trip ------------------------------------
const suffix = toDataSuffix(ATTRIBUTION_CODE);
const roundtrip = fromDataSuffix(suffix);
check(
  'ERC-8021 suffix round-trips to the issued code (schema 0)',
  roundtrip?.schemaId === 0 && roundtrip?.codes?.length === 1 && roundtrip.codes[0] === ATTRIBUTION_CODE,
);

// --- 3. Key file derives the enrolled address -------------------------------
let account = null;
try {
  account = loadAgentAccount();
  check(
    'key file derives the enrolled agent wallet address',
    account.address.toLowerCase() === AGENT_WALLET_ADDRESS.toLowerCase(),
  );
} catch (e) {
  check('key file derives the enrolled agent wallet address', false, e.message);
}

// --- 4/5. Tagged sends through the real client factory (fake transport) -----
function fakeTransport(capture) {
  return custom({
    async request({ method, params }) {
      switch (method) {
        case 'eth_chainId':
          return numberToHex(11142220);
        case 'eth_sendRawTransaction':
          capture.rawTx = params[0];
          return `0x${'ab'.repeat(32)}`;
        case 'eth_getTransactionCount':
          return '0x0';
        case 'eth_blockNumber':
          return '0x1';
        case 'eth_gasPrice':
          return '0x77359400';
        case 'eth_maxPriorityFeePerGas':
          return '0x3b9aca00';
        case 'eth_estimateGas':
          return '0x5208';
        case 'eth_call':
          return '0x';
        case 'eth_getBalance':
          return '0x0';
        default:
          throw new Error(`fake transport: unhandled method ${method}`);
      }
    },
  });
}

async function capturedSend(request) {
  const capture = {};
  const { walletClient } = createAgentClients('testnet', { transport: fakeTransport(capture) });
  await walletClient.sendTransaction({
    type: 'eip1559',
    nonce: 0,
    gas: 100_000n,
    maxFeePerGas: 2_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
    ...request,
  });
  if (!capture.rawTx) throw new Error('fake transport captured nothing');
  const parsed = parseTransaction(capture.rawTx);
  return parsed.input ?? parsed.data;
}

try {
  const input = await capturedSend({ to: AGENT_WALLET_ADDRESS, value: 1n });
  check(
    'plain transfer via tagged client carries exactly the suffix as data',
    input === suffix && fromDataSuffix(input)?.codes?.includes(ATTRIBUTION_CODE) === true,
  );
} catch (e) {
  check('plain transfer via tagged client carries exactly the suffix as data', false, e.message);
}

try {
  const callData = encodeFunctionData({
    abi: erc20Abi,
    functionName: 'transfer',
    args: [AGENT_WALLET_ADDRESS, 1n],
  });
  const input = await capturedSend({ to: TOKENS.USDT, value: 0n, data: callData });
  const stripped = input.slice(0, input.length - (suffix.length - 2));
  check(
    'contract call via tagged client keeps calldata intact and appends the suffix',
    stripped === callData && fromDataSuffix(input)?.codes?.includes(ATTRIBUTION_CODE) === true,
  );
} catch (e) {
  check('contract call via tagged client keeps calldata intact and appends the suffix', false, e.message);
}

// --- 6. Offline construct + sign --------------------------------------------
try {
  const { rawTransaction, hash } = await buildAndSignTransactionOffline(
    { to: AGENT_WALLET_ADDRESS, value: 1n, nonce: 0, gas: 21_000n },
    'testnet',
  );
  const parsed = parseTransaction(rawTransaction);
  const input = parsed.input ?? parsed.data;
  check(
    'offline builder signs a tx whose data decodes to the issued code',
    fromDataSuffix(input)?.codes?.includes(ATTRIBUTION_CODE) === true && /^0x[0-9a-f]{64}$/.test(hash),
  );
} catch (e) {
  check('offline builder signs a tx whose data decodes to the issued code', false, e.message);
}

// --- 7. ERC-8004 builder ------------------------------------------------------
try {
  const built = buildRegisterRequest({ network: 'testnet' });
  const decoded = decodeRegisterCalldata(built.data);
  check(
    'ERC-8004 register() construction (testnet registry, decode round-trip, tagged variant)',
    built.registry === '0x8004A818BFB912233c491871b3d84c89A494BD9e' &&
      ERC8004.mainnet.identityRegistry === '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' &&
      decoded.functionName === 'register' &&
      decoded.args[0] === built.agentURI &&
      fromDataSuffix(built.taggedData)?.codes?.includes(ATTRIBUTION_CODE) === true,
  );
} catch (e) {
  check('ERC-8004 register() construction', false, e.message);
}

// --- 8. Registration file on disk matches the builder -------------------------
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, canonical(value[k])]),
    );
  }
  return value;
}
try {
  const onDisk = JSON.parse(readFileSync(new URL('../agent-registration.json', import.meta.url), 'utf8'));
  check(
    'agent-registration.json matches buildRegistrationFile() (deep, key-order-insensitive)',
    JSON.stringify(canonical(onDisk)) === JSON.stringify(canonical(buildRegistrationFile())),
  );
} catch (e) {
  check('agent-registration.json matches buildRegistrationFile()', false, e.message);
}

// --- 9. Track skeletons --------------------------------------------------------
try {
  const reqs = buildPaymentRequirements({ resource: 'https://example.com/x', amountUsdt: '10000' });
  check(
    'track skeletons load; corridor tokens match config; x402 PayTo is the agent wallet',
    CORRIDOR_FLOW.length >= 4 &&
      AGENT_VAULT_FLOW.length >= 4 &&
      ALTANA_FLOW.length >= 4 &&
      SUPPORTED_LOCAL_STABLES.IDRX === TOKENS.IDRX &&
      SUPPORTED_LOCAL_STABLES.cNGN === TOKENS.cNGN &&
      reqs.payTo === AGENT_WALLET_ADDRESS,
  );
} catch (e) {
  check('track skeletons load', false, e.message);
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) process.exit(1);
