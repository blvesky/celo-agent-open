<!-- Draft section to append to the repo README once the code lands in the
     repository. Wording follows the honest-status rule: plans are labelled
     as plans, only landed evidence is stated as fact. -->

## Build status & on-chain evidence

Attribution: every transaction from the agent wallet goes through a single
wallet client extended with the ERC-8021 suffix for the program-issued code
`celo_82f3c439feec` (see `src/wallet.mjs`). The code is asserted at startup
against the value issued at enrollment.

| # | Evidence | Status |
|---|----------|--------|
| 1 | Wallet client with attribution tag wired in (`src/`), balance/send/verify/register scripts (`scripts/`) | Code written 2026-11-28 |
| 2 | CELO faucet claim (0.25 CELO, code PM2M4C) | Pending — web-form claim on FaucetDrops |
| 3 | USD₮ faucet claim (0.10 USD₮, code QXO4ND) | Pending — web-form claim on FaucetDrops |
| 4 | ERC-8004 Identity Registry registration (registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`) | Script ready (`scripts/register-8004.mjs`); blocked on faucet gas |
| 5 | First tagged transaction + `verifyTx` decode | Not yet — no transaction sent before the tag was wired in |
