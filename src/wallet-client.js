// The single wallet-client factory for this repository.
//
// RULE (SUBMIT-PACKAGE §6.2): every transaction this agent ever sends goes
// through the client built here, because the attribution tag is attached
// HERE — at client construction, via the official @celo/attribution-tags
// extension — not remembered at each call site. The one call site that
// forgets the suffix produces an untagged transaction that Loops never
// credits, with no error anywhere. Do not build wallet clients elsewhere.

import {
  createPublicClient,
  createWalletClient,
  http,
  erc20Abi,
  formatEther,
  formatUnits,
  keccak256,
  concat,
} from 'viem';
import { withAttribution, toDataSuffix } from '@celo/attribution-tags';
import {
  AGENT_WALLET_ADDRESS,
  ATTRIBUTION_CODE,
  CHAINS,
  TOKENS,
  assertAttributionCode,
} from './config.js';
import { loadAgentAccount } from './keystore.js';

/**
 * Build the agent's clients for a network ('mainnet' | 'testnet').
 *
 * The wallet client is extended with withAttribution(ISSUED_CODE), so every
 * sendTransaction / writeContract through it automatically carries the
 * ERC-8021 Schema 0 suffix with the enrollment-issued code.
 *
 * `transport` is injectable for offline self-checks (fake transport);
 * production callers omit it and get http() to the chain's default RPC.
 */
export function createAgentClients(network = 'mainnet', { transport } = {}) {
  assertAttributionCode();
  const chain = CHAINS[network];
  if (!chain) throw new Error(`Unknown network "${network}" (use 'mainnet' or 'testnet')`);
  const account = loadAgentAccount();
  const t = transport ?? http();
  const publicClient = createPublicClient({ chain, transport: t });
  const walletClient = createWalletClient({ account, chain, transport: t }).extend(
    withAttribution(ATTRIBUTION_CODE),
  );
  return { network, chain, account, publicClient, walletClient };
}

/** Read-only public client (never touches the key file). */
export function createReadClient(network = 'mainnet', { transport } = {}) {
  const chain = CHAINS[network];
  if (!chain) throw new Error(`Unknown network "${network}" (use 'mainnet' or 'testnet')`);
  return createPublicClient({ chain, transport: transport ?? http() });
}

// ---------------------------------------------------------------------------
// Balances (read-only)
// ---------------------------------------------------------------------------

/**
 * CELO + USD₮ balances of the agent wallet.
 * USD₮ exists on mainnet only; on testnet only CELO is reported.
 */
export async function getBalances(network = 'mainnet', opts = {}) {
  const publicClient = createReadClient(network, opts);
  const address = AGENT_WALLET_ADDRESS;
  const celoWei = await publicClient.getBalance({ address });
  const result = {
    network,
    address,
    celoWei,
    celo: formatEther(celoWei),
  };
  if (network === 'mainnet') {
    const usdtRaw = await publicClient.readContract({
      address: TOKENS.USDT,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [address],
    });
    result.usdtRaw = usdtRaw;
    result.usdt = formatUnits(usdtRaw, 6); // USD₮ has 6 decimals
  }
  return result;
}

// ---------------------------------------------------------------------------
// Sending (tagged by construction)
// ---------------------------------------------------------------------------

/**
 * Send a transaction through the tagged wallet client.
 * The attribution suffix is appended by the client extension — callers must
 * NOT append it themselves (the SDK merges Schema 0 tags, but double-tagging
 * by hand is exactly the failure mode the factory exists to prevent).
 *
 * Nothing in this repository's scripts calls this yet: first real sends
 * happen only after faucet funding + a verifyTx check of the first tx
 * (SUBMIT-PACKAGE §6.2 step 3).
 */
export async function sendTaggedTransaction(request, network = 'mainnet', opts = {}) {
  const { walletClient } = createAgentClients(network, opts);
  return walletClient.sendTransaction(request);
}

/** Contract write through the tagged wallet client (same tagging guarantee). */
export async function writeTaggedContract(request, network = 'mainnet', opts = {}) {
  const { walletClient } = createAgentClients(network, opts);
  return walletClient.writeContract(request);
}

// ---------------------------------------------------------------------------
// Offline construct + sign (dry-runs and self-checks; never broadcasts)
// ---------------------------------------------------------------------------

/**
 * Build an EIP-1559 transaction for the agent wallet, append the ERC-8021
 * attribution suffix to its data exactly as the client extension would
 * (toDataSuffix of the issued code), and sign it locally.
 *
 * Returns the unsigned request, the final tagged calldata, the signed raw
 * transaction and its hash. The raw transaction is NOT broadcast.
 *
 * nonce / fee fields must be supplied by the caller (they come from the
 * network at real send time); offline callers pass placeholders.
 */
export function buildAndSignTransactionOffline(
  { to, value = 0n, data = '0x', nonce, gas, maxFeePerGas, maxPriorityFeePerGas },
  network = 'mainnet',
) {
  assertAttributionCode();
  const chain = CHAINS[network];
  if (!chain) throw new Error(`Unknown network "${network}"`);
  if (nonce === undefined || gas === undefined) {
    throw new Error('Offline builder needs explicit nonce and gas (no RPC in dry-run mode).');
  }
  const account = loadAgentAccount();
  const taggedData = concat([data, toDataSuffix(ATTRIBUTION_CODE)]);
  // account.signTransaction serializes an EIP-1559 payload directly, so the
  // chainId must be an explicit field (the wallet-client send path fills it
  // from the client's chain; the raw signer does not).
  const request = {
    chainId: chain.id,
    type: 'eip1559',
    to,
    value,
    data: taggedData,
    nonce,
    gas,
    maxFeePerGas: maxFeePerGas ?? 2_000_000_000n,
    maxPriorityFeePerGas: maxPriorityFeePerGas ?? 1_000_000_000n,
  };
  return account.signTransaction(request).then((rawTransaction) => ({
    request: { ...request, account: account.address },
    taggedData,
    rawTransaction,
    hash: keccak256(rawTransaction),
  }));
}
