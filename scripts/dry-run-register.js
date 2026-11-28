// ERC-8004 registration dry-run — OFFLINE. Sends nothing, uses no key.
//
// Builds the register() transaction for the TESTNET Identity Registry with
// the exact agentURI the real registration will carry (the raw GitHub URL
// of agent-registration.json in this repo), and verifies the construction
// end to end:
//   - calldata decodes back to register(agentURI) with the exact URI
//   - the tagged variant ends with our ERC-8021 suffix, which decodes to
//     the issued attribution code
//   - registry address / chain match the official Celo docs values
//
// The same builder (src/erc8004.js) is what the real registration will use
// on mainnet once the wallet is funded; at send time the tx goes through
// the tagged wallet client and the agentId is read from the Registered
// event on the receipt. (The .mjs register script's --dry-run, by
// contrast, simulates against mainnet and requires a funded wallet; this
// dry-run is fully offline and needs neither funds nor RPC.)

import { fromDataSuffix } from '@celo/attribution-tags';
import {
  buildRegisterRequest,
  decodeRegisterCalldata,
} from '../src/erc8004.js';
import { CHAINS, ERC8004 } from '../src/config.js';

const network = 'testnet';
const built = buildRegisterRequest({ network });

const decoded = decodeRegisterCalldata(built.data);
const suffixDecoded = fromDataSuffix(built.taggedData);

const checks = [
  ['registry is the official Celo Sepolia Identity Registry', built.registry === ERC8004.testnet.identityRegistry],
  ['chain is Celo Sepolia (11142220)', CHAINS.testnet.id === 11142220],
  ['calldata decodes to register()', decoded.functionName === 'register'],
  ['decoded agentURI matches exactly', decoded.args[0] === built.agentURI],
  ['tagged data ends with a decodable suffix', suffixDecoded !== null],
  ['suffix carries the issued code', suffixDecoded?.codes?.includes('celo_82f3c439feec') === true],
  ['suffix schema is 0', suffixDecoded?.schemaId === 0],
];

console.log('ERC-8004 register() dry-run (testnet, unsigned, NOT sent)');
console.log('  registry :', built.registry);
console.log('  chain    :', CHAINS.testnet.name, `(${CHAINS.testnet.id})`);
console.log('  from     :', built.from);
console.log('  agentURI :', built.agentURI);
console.log('  data     :', built.data.slice(0, 74) + '…', `(${built.data.length} hex chars)`);
console.log('  tagged   :', built.taggedData.slice(0, 74) + '…', `(${built.taggedData.length} hex chars)`);
let failed = 0;
for (const [name, ok] of checks) {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
if (failed) {
  console.error(`dry-run verification FAILED (${failed} checks)`);
  process.exit(1);
}
console.log('dry-run OK — construction verified, nothing was sent.');
