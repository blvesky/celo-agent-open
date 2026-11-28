// Read-only balance check for the agent wallet (no key needed beyond the
// address assertion in the client factory — this script uses only the
// public client).
import { formatEther, formatUnits } from 'viem';
import { getPublicClient } from '../src/wallet.mjs';
import { AGENT_ADDRESS, USDT_ADDRESS } from '../src/config.mjs';

const ERC20_BALANCE_ABI = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'decimals',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
];

const client = getPublicClient();

const [celoWei, nonce] = await Promise.all([
  client.getBalance({ address: AGENT_ADDRESS }),
  client.getTransactionCount({ address: AGENT_ADDRESS }),
]);
const usdtDecimals = await client.readContract({
  address: USDT_ADDRESS,
  abi: ERC20_BALANCE_ABI,
  functionName: 'decimals',
});
const usdtRaw = await client.readContract({
  address: USDT_ADDRESS,
  abi: ERC20_BALANCE_ABI,
  functionName: 'balanceOf',
  args: [AGENT_ADDRESS],
});

console.log(`Agent wallet: ${AGENT_ADDRESS}`);
console.log(`CELO:  ${formatEther(celoWei)} (${celoWei} wei)`);
console.log(`USD₮:  ${formatUnits(usdtRaw, usdtDecimals)} (${usdtRaw} raw, ${usdtDecimals} decimals)`);
console.log(`Nonce: ${nonce}`);
