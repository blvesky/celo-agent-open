# Celo Agent Open

An autonomous agent that does real economic jobs on Celo mainnet for a named
user (Wentian Yu, a solo builder who receives and spends across currencies):
stablecoin FX corridor payouts, x402 per-request checkouts, and session-key
smart-wallet payments. Built for the Celo "Agents Open for Business"
hackathon (Loops House). Code written during the hackathon, from 2026-11-20.

- Agent wallet: `0xaF63F7B980e8B5A7DF8d553fA4c72a0b2C4204AE`
- Attribution tag (ERC-8021): `celo_82f3c439feec` — appended to every
  transaction the agent sends, verified per transaction with `verifyTx`.
- ERC-8004 identity: **agentId 10273**

## Onchain evidence

| Step | Result | Transaction |
|---|---|---|
| Faucet claim, CELO 0.25 | mined | `3a58d643f66de1b61414bf53a2cdac7ea6ed596079d651a0475369d6f3a5f580` |
| Faucet claim, USD₮ 0.10 | mined | `441ef57b7b57a36a0dba65e67c82db0134cc59a64ebdb551300135ff10f31455` |
| ERC-8004 registration | agentId **10273**, block 84592700, `ownerOf(10273)` = agent wallet | `0x996293be73e745d52c0672f0add1c82141d6cc0457efd944046f2550b8c94c13` |
| x402 paid call (buy gateway, `chainstack/celo-rpc`) | 0.01 USD₮, HTTP 200, real RPC result returned | `0x27670abe7f8bf80c03b47532864e7676379bb2563566abfeeb72d9530a7ab770` |

Wallet state after the runs above: CELO 0.209207185, USD₮ 0.09, nonce 1.

## Track status — honest version

**Track 1 · Stablecoin Corridors (Textile FX) — implemented, conversion not
executed (funding floor).** The full loop is implemented and tested against
the live API (`scripts/swap-corridor.mjs`): EIP-712 TakerControl proof of
control, firm RFQ, tagged approval + swap execution, settlement polling, and
a payout leg to an external recipient. A 0.10 USD₮ preview quote was priced
live. Executing a firm quote is impossible from faucet funding alone:
Textile's firm-RFQ minimum is 1.00 USD₮ on **every** listed corridor —
verified directly against the API for IDRX, cNGN, wARS, wBRL, wMXN and wCOP
(each returns `sellAmount is below the RFQ minimum (1000000 atomic units)`,
e.g. request ids `req_b8dc8217`, `req_ae0fabdd`, `req_130e58d5`). The USD₮
faucet pays 0.10 once per address, so the wallet sits 0.91 USD₮ below the
floor. The payout recipient (a real user outside the team) is also not yet
designated, so the payout leg has not run either.

**Track 2 · Agent Vault checkouts — x402 half executed.** A real paid x402
call settled on mainnet (see evidence table). The Agent Vault sign-in half
requires the owner's own Agent Vault account holding a website login; that
account is the owner's to create, so the sign-in demo has not run.

**Track 4 · Altana session-key wallet — implemented, grant not executed
(funding floor).** The full loop is implemented on `@altananetwork/sdk` 1.2
(`scripts/altana-loop.mjs`): counterfactual smart wallet (same address as
the agent wallet, 7702-style), funding step, a scoped session policy
(USD₮-contract allowlist only, 0.05 USD₮/day cap, 3-day expiry), session
payment, and one-transaction revoke. The grant itself is blocked by the
Altana KeyStore registration cost: the relay quotes ≈24.44 CELO of native
value for the first registration (two intents), against a wallet balance of
0.209 CELO, and rejects with `insufficient_funds`. None of the free sources we checked
provides CELO at that size (see below).

**Funding search (why the two floors stand).** The hackathon operates
exactly two faucets (0.25 CELO + 0.10 USD₮, one claim per address — a second
claim reverts onchain). The faucet operator owns no other drops. Swapping
the entire CELO balance on Mento yields ≈0.1 USD₮ of value at best, an
order of magnitude under the Textile floor. The remaining public mainnet
faucets are dust-sized and gated (Stakely: captcha + public tweet, ~0.01
CELO class) or identity-gated (Google Cloud's USA₮ faucet requires Self
biometric verification by the owner in person, and pays USA₮, not USD₮).

## Layout

- `src/config.js` — chain, token, registry addresses; attribution code.
- `src/wallet-client.js` — the single tagged wallet client factory.
- `src/tracks/corridors.js` — Textile FX RFQ → swap → settlement → payout.
- `src/tracks/altana.js` — Altana smart wallet + session-key policy.
- `scripts/` — runnable entry points: `register-8004.mjs`,
  `swap-corridor.mjs`, `altana-loop.mjs`, `balance.mjs`, `selfcheck.js`.
- `agent-registration.json` — the ERC-8004 registration file (agentId 10273).

## Run it

```bash
node scripts/selfcheck.js          # 9/9 local checks
node scripts/balance.mjs           # live wallet balances
node scripts/swap-corridor.mjs --to IDRX --amount 1.00 --recipient <external address>
node scripts/altana-loop.mjs       # needs ≈24.44 CELO for the KeyStore grant
```
