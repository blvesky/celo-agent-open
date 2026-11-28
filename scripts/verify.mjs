// Decode the ERC-8021 attribution suffix of any transaction.
// Usage: node scripts/verify.mjs <txHash>
import { verifyTx } from '@celo/attribution-tags';
import { getPublicClient } from '../src/wallet.mjs';

const [, , hash] = process.argv;
if (!hash) {
  console.error('Usage: node scripts/verify.mjs <txHash>');
  process.exit(2);
}

const result = await verifyTx({ client: getPublicClient(), hash });
console.log(result ? JSON.stringify(result) : 'null (no attribution suffix found)');
