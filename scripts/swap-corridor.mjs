// Track 1 minimal loop: Textile FX conversion + payout to an external
// recipient, end to end, with attribution-tag verification on every tx.
//
// Usage:
//   node scripts/swap-corridor.mjs --to IDRX --amount 1.00 \
//       --recipient 0xExternalAddress [--payout-fraction 0.5] [--dry-run]
//
//   --amount           USD₮ to convert (human units, 6 decimals)
//   --recipient        address OUTSIDE the team that receives the local
//                      stablecoin (track rule). Required unless --no-payout.
//   --payout-fraction  share of the received local stable paid out (default 0.5)
//   --dry-run          request the firm quote and stop (no transactions)
//   --no-payout        convert only, skip the payout leg
//
// Gas: if the wallet holds no CELO, transactions are sent with
// feeCurrency = USD₮ (Celo fee abstraction), per the Agentic DeFi guide.
import { erc20Abi, formatUnits, parseUnits } from 'viem';
import { verifyTx } from '@celo/attribution-tags';
import { TOKENS } from '../src/config.js';
import { createAgentClients, createReadClient } from '../src/wallet-client.js';
import { AGENT_WALLET_ADDRESS, ATTRIBUTION_CODE } from '../src/config.js';
import {
  executeSwap,
  getRfqStatus,
  payoutLocalStable,
  requestQuote,
  submitSwapHash,
  SUPPORTED_LOCAL_STABLES,
} from '../src/tracks/corridors.js';

const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const toSymbol = arg('to', 'IDRX');
const amountHuman = arg('amount', '1.00');
const recipient = arg('recipient', null);
const payoutFraction = Number(arg('payout-fraction', '0.5'));
const dryRun = args.includes('--dry-run');
const noPayout = args.includes('--no-payout');

if (!SUPPORTED_LOCAL_STABLES[toSymbol]) {
  console.error(`--to must be one of: ${Object.keys(SUPPORTED_LOCAL_STABLES).join(', ')}`);
  process.exit(1);
}
if (!noPayout && !recipient) {
  console.error('--recipient is required (external payout address) unless --no-payout is given.');
  process.exit(1);
}

const publicClient = createReadClient('mainnet');
const celoWei = await publicClient.getBalance({ address: AGENT_WALLET_ADDRESS });
const usdtRaw = await publicClient.readContract({
  address: TOKENS.USDT, abi: erc20Abi, functionName: 'balanceOf', args: [AGENT_WALLET_ADDRESS],
});
console.log(`Balances: CELO=${celoWei} wei, USD₮=${formatUnits(usdtRaw, 6)}`);
const sellAmount = parseUnits(amountHuman, 6);
if (usdtRaw < sellAmount) {
  console.error(`BLOCKED: USD₮ balance ${formatUnits(usdtRaw, 6)} < requested sell ${amountHuman}. Top up USD₮ first (the faucet allows one claim per address and may already be used).`);
  process.exit(1);
}
const feeCurrency = celoWei === 0n ? TOKENS.USDT : undefined;
console.log(feeCurrency ? 'Gas strategy: feeCurrency = USD₮ (no CELO in wallet)' : 'Gas strategy: native CELO');

console.log(`Requesting firm quote: ${amountHuman} USD₮ -> ${toSymbol} ...`);
const rfq = await requestQuote({ toTokenSymbol: toSymbol, sellAmount });
const q = rfq.quote;
console.log(`Quote: rfqId=${rfq.rfqId} takerPays=${q.takerPays} buyAmount=${q.buyAmount} fee=${q.feeAmount} expiresAt=${q.expiresAt}`);
if (dryRun) {
  console.log('Dry run: quote received, no transactions sent.');
  process.exit(0);
}

const { publicClient: pc } = createAgentClients('mainnet');
const checkTag = async (hash, label) => {
  const tag = await verifyTx({ client: pc, hash });
  const ok = !!tag && tag.codes.includes(ATTRIBUTION_CODE);
  console.log(`${label}: ${hash} tag=${JSON.stringify(tag)} ${ok ? 'TAG OK' : 'TAG MISSING!'}`);
  return ok;
};

console.log('Executing swap ...');
const { approvalHash, swapHash } = await executeSwap(rfq, { feeCurrency });
if (approvalHash) {
  await checkTag(approvalHash, 'approval tx');
  console.log(`approval tx: ${approvalHash}`);
}
const swapReceipt = await pc.waitForTransactionReceipt({ hash: swapHash });
console.log(`swap tx mined: block ${swapReceipt.blockNumber}, status ${swapReceipt.status}`);
await checkTag(swapHash, 'swap tx');

await submitSwapHash(rfq.rfqId, rfq.claimToken, swapHash);
console.log('Swap hash submitted to Textile. Polling settlement ...');
let status = null;
for (let i = 0; i < 20; i++) {
  status = await getRfqStatus(rfq.rfqId, rfq.claimToken);
  console.log(`  status: ${JSON.stringify(status).slice(0, 200)}`);
  if (['settled', 'filled', 'complete', 'completed'].includes(String(status.status))) break;
  await new Promise((r) => setTimeout(r, 3000));
}

const tokenAddr = SUPPORTED_LOCAL_STABLES[toSymbol];
const localBal = await pc.readContract({
  address: tokenAddr, abi: erc20Abi, functionName: 'balanceOf', args: [AGENT_WALLET_ADDRESS],
});
console.log(`${toSymbol} balance after swap: ${localBal} base units`);

if (noPayout) {
  console.log('Skipping payout (--no-payout).');
  process.exit(0);
}
const payoutAmount = BigInt(Math.floor(Number(localBal) * payoutFraction));
if (payoutAmount <= 0n) {
  console.error('BLOCKED: nothing to pay out (local stable balance is 0).');
  process.exit(1);
}
console.log(`Paying out ${payoutAmount} ${toSymbol} base units to ${recipient} ...`);
const payoutHash = await payoutLocalStable(
  { tokenSymbol: toSymbol, recipient, amount: payoutAmount },
  { feeCurrency },
);
const payoutReceipt = await pc.waitForTransactionReceipt({ hash: payoutHash });
console.log(`payout tx mined: block ${payoutReceipt.blockNumber}, status ${payoutReceipt.status}`);
await checkTag(payoutHash, 'payout tx');

console.log('\nEVIDENCE');
console.log(JSON.stringify({
  rfqId: rfq.rfqId,
  approvalHash,
  swapHash,
  payoutHash,
  recipient,
  payoutAmount: payoutAmount.toString(),
  token: toSymbol,
}, null, 2));
