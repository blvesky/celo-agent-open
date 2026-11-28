// Send a CELO transfer through the tagged wallet client, then verify the
// attribution suffix landed on-chain.
//
// Usage:
//   node scripts/send.mjs <toAddress> <amountInCelo>
// Example:
//   node scripts/send.mjs 0xRecipient... 0.001
//
// The send goes through getWalletClient(), so the ERC-8021 attribution
// suffix is attached automatically. After the receipt, verifyTx decodes
// the suffix and this script fails loudly if the issued code is missing.
import { parseEther } from 'viem';
import { verifyTx } from '@celo/attribution-tags';
import { getPublicClient, getWalletClient } from '../src/wallet.mjs';
import { ATTRIBUTION_CODE } from '../src/config.mjs';

const [, , to, amount] = process.argv;
if (!to || !amount) {
  console.error('Usage: node scripts/send.mjs <toAddress> <amountInCelo>');
  process.exit(2);
}

const wallet = getWalletClient();
const hash = await wallet.sendTransaction({ to, value: parseEther(amount) });
console.log(`Sent: ${hash}`);

const receipt = await getPublicClient().waitForTransactionReceipt({ hash });
console.log(`Mined in block ${receipt.blockNumber}, status ${receipt.status}`);

const result = await verifyTx({ client: getPublicClient(), hash });
if (!result || !result.codes.includes(ATTRIBUTION_CODE)) {
  console.error(`ATTRIBUTION CHECK FAILED: on-chain codes = ${JSON.stringify(result?.codes ?? null)}`);
  process.exit(1);
}
console.log(`Attribution verified on-chain: codes = ${JSON.stringify(result.codes)}, schemaId = ${result.schemaId}`);
