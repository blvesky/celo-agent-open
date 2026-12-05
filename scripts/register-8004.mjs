// Register Celo Agent Open in the ERC-8004 Identity Registry on Celo mainnet.
//
// Official flow (docs.celo.org/build-on-celo/build-with-ai/8004 and
// github.com/erc-8004/erc-8004-contracts):
//   1. Publish the registration file (agent-registration.json in this repo).
//   2. Call register(agentURI) on the Identity Registry from the agent
//      wallet — registration sets the agent wallet to the sender.
//   3. Read the agentId from the `Registered` event on the receipt (the
//      return value at simulation time is not reliable).
//   4. Update agent-registration.json in this repo with the agentId under
//      `registrations` and commit it (the URI itself does not change).
//
// The call goes through the tagged wallet client, so the registration
// transaction itself carries the attribution suffix.
//
// Usage:
//   node scripts/register-8004.mjs            # preflight + simulate + send
//   node scripts/register-8004.mjs --dry-run  # preflight + simulate only
import { parseEventLogs } from 'viem';
import { verifyTx } from '@celo/attribution-tags';
import { getPublicClient, getWalletClient } from '../src/wallet.mjs';
import {
  AGENT_ADDRESS,
  AGENT_REGISTRATION_URI,
  ATTRIBUTION_CODE,
  IDENTITY_REGISTRY,
} from '../src/config.mjs';

export const IDENTITY_REGISTRY_ABI = [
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
    type: 'function',
    name: 'getAgentWallet',
    stateMutability: 'view',
    inputs: [{ name: 'agentId', type: 'uint256' }],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'tokenURI',
    stateMutability: 'view',
    inputs: [{ name: 'tokenId', type: 'uint256' }],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    type: 'event',
    name: 'Registered',
    inputs: [
      { name: 'agentId', type: 'uint256', indexed: true },
      { name: 'agentURI', type: 'string', indexed: false },
      { name: 'owner', type: 'address', indexed: true },
    ],
  },
];

const dryRun = process.argv.includes('--dry-run');
const publicClient = getPublicClient();

// --- Preflight: the agent wallet needs gas — CELO, or USD₮ via Celo fee
// abstraction (feeCurrency), which the Agentic DeFi guide documents. -------
const balance = await publicClient.getBalance({ address: AGENT_ADDRESS });
console.log(`Agent wallet CELO balance: ${balance} wei`);
let feeCurrency;
if (balance === 0n) {
  const { erc20Abi } = await import('viem');
  const usdt = await publicClient.readContract({
    address: '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e',
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [AGENT_ADDRESS],
  });
  console.log(`Agent wallet USD₮ balance (raw): ${usdt}`);
  if (usdt === 0n) {
    console.error(
      'BLOCKED: agent wallet holds 0 CELO and 0 USD₮ — no gas for the registration transaction. ' +
        'Claim the hackathon faucets first (see EXEC-LOG / README evidence notes), then re-run.'
    );
    process.exit(1);
  }
  feeCurrency = '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e';
  console.log('Gas strategy: feeCurrency = USD₮ (fee abstraction)');
}

// --- Simulate (catches a wrong ABI / registry before spending gas). -------
const { request } = await publicClient.simulateContract({
  account: AGENT_ADDRESS,
  address: IDENTITY_REGISTRY,
  abi: IDENTITY_REGISTRY_ABI,
  functionName: 'register',
  args: [AGENT_REGISTRATION_URI],
});
console.log(`Simulation OK. Registering with agentURI = ${AGENT_REGISTRATION_URI}`);

if (dryRun) {
  console.log('Dry run: simulation passed, no transaction sent.');
  process.exit(0);
}

// --- Send through the tagged client. ---------------------------------------
// NOTE: simulateContract's request carries `account` as a bare address
// string; passing it through would downgrade the send to a JSON-RPC
// account (eth_sendTransaction, which public RPCs reject). Override it
// with the wallet's local account so viem signs locally and submits via
// eth_sendRawTransaction.
const wallet = getWalletClient();
const hash = await wallet.writeContract(
  feeCurrency
    ? { ...request, account: wallet.account, feeCurrency }
    : { ...request, account: wallet.account },
);
console.log(`Registration tx sent: ${hash}`);

const receipt = await publicClient.waitForTransactionReceipt({ hash });
console.log(`Mined in block ${receipt.blockNumber}, status ${receipt.status}`);

const events = parseEventLogs({ abi: IDENTITY_REGISTRY_ABI, logs: receipt.logs });
const registered = events.find((e) => e.eventName === 'Registered');
if (!registered) {
  console.error('No Registered event found in the receipt — inspect the transaction manually.');
  process.exit(1);
}
const agentId = registered.args.agentId;
console.log(`agentId: ${agentId}`);
console.log(`agentRegistry: eip155:42220:${IDENTITY_REGISTRY}`);

const onChainWallet = await publicClient.readContract({
  address: IDENTITY_REGISTRY,
  abi: IDENTITY_REGISTRY_ABI,
  functionName: 'getAgentWallet',
  args: [agentId],
});
console.log(`On-chain agentWallet: ${onChainWallet}`);

const tag = await verifyTx({ client: publicClient, hash });
console.log(`Attribution on registration tx: ${JSON.stringify(tag)}`);
if (!tag || !tag.codes.includes(ATTRIBUTION_CODE)) {
  console.error('WARNING: attribution code not found on the registration transaction.');
}

console.log(
  '\nNext steps:\n' +
    `1. Add { "agentRegistry": "eip155:42220:${IDENTITY_REGISTRY}", "agentId": ${agentId} } ` +
    'to `registrations` in agent-registration.json and commit it.\n' +
    `2. Check the agent on https://8004scan.io (agentId ${agentId}).\n` +
    '3. Record the tx hash and agentId in the README evidence table.'
);
