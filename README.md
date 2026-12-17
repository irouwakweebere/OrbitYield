# OrbitYield

OrbitYield is a Stellar **testnet** dashboard and non-custodial Circle testnet USDC payment prototype. It combines published benchmark data with live Stellar Horizon account, asset-search, activity, and payment-preparation APIs.

## What it does

- Displays live published 3-month U.S. Treasury and SOFR observations, plus New York Fed SOFR history.
- Searches Stellar testnet classic assets by code and shows their issuers.
- Connects to the Varial browser extension, reads testnet account balances and payment history, and prepares/signs/submits a standard Stellar classic USDC payment.

**Who it is for:** Stellar developers, testnet users, and judges evaluating an early-stage wallet/payment workflow. It is a demo, not financial advice or a production payment service.

## How to run

Requires Node.js 22.12+ and npm. From the cloned repository root:

```sh
cd orbityield
npm ci
npm run dev
```

`npm run dev` is the one command that starts the demo after installation. Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The Express API runs on port 3001 and Vite proxies `/api` requests to it. Keep the terminal open; press `Ctrl+C` to stop both servers.

For wallet connection, open the Vite URL in desktop Chrome with [Varial Wallet](https://docs.varialwallet.com/) installed and unlocked, and select **Stellar Testnet**. VS Code's embedded preview cannot access Chrome extensions. Exploring the dashboard does not require a wallet.

### Environment variables

No environment variables, API keys, `.env` file, or user credentials are required to run the app. It is fixed to Stellar testnet.

Optional test settings:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `BASE_URL` | Browser and Horizon smoke tests | Override the app URL (default `http://127.0.0.1:3001`). |
| `CHROME_PATH` | `npm run test:e2e` | Use an existing Chrome/Chromium executable. |
| `CHROME_NO_SANDBOX=1` | Browser tests | Enable Chromium's no-sandbox option when required by the test environment. |
| `TEST_BROWSER=1` | `npm run test:horizon` | Include an additional mocked-wallet mobile browser check. |

## Stellar network and verification

This prototype is **hard-coded to Stellar testnet**. Payment uses a Stellar classic payment operation for Circle testnet USDC (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`). The server validates account state, trustlines, balance, destination capacity, and the memo-required flag before preparing a transaction; the wallet must approve signing.

There are **no Soroban contracts or contract IDs** in this release. The app does not invoke a smart contract. The verifiable on-chain evidence below is from the live Horizon smoke test: temporary Friendbot accounts establish Circle USDC trustlines and set/clear a memo-required account flag. These are setup transactions, **not USDC payments**. Re-run `npm run test:horizon` against the local API to create fresh evidence; this writes to public testnet and consumes test XLM.

### Testnet transaction evidence

These successful Stellar testnet transactions were emitted by the Horizon smoke test on 2026-12-17. Each link opens the transaction on Stellar Expert. They are setup transactions, not USDC payments:

| Operation | Transaction |
| --- | --- |
| Circle USDC trustline setup (account 1) | [daa1a857b8de77d8157fc532d3afad86cd03c72cea3a0c3c9bfd463a36e3bbc8](https://stellar.expert/explorer/testnet/tx/daa1a857b8de77d8157fc532d3afad86cd03c72cea3a0c3c9bfd463a36e3bbc8) |
| Circle USDC trustline setup (account 2) | [135958146e1338995782ce97fde53f1d5aea0d0162484aa50e7765ae3de9bc48](https://stellar.expert/explorer/testnet/tx/135958146e1338995782ce97fde53f1d5aea0d0162484aa50e7765ae3de9bc48) |
| Set temporary memo-required flag | [7db7baf8a8b305c2862b42ef8286279d8aa764a94a493bccbbcc318d24bc1d12](https://stellar.expert/explorer/testnet/tx/7db7baf8a8b305c2862b42ef8286279d8aa764a94a493bccbbcc318d24bc1d12) |
| Clear temporary memo-required flag | [ce7e36cf7deddc264e82680187fd7b6970852e6de88dadc63d1dfba6b046ae6b](https://stellar.expert/explorer/testnet/tx/ce7e36cf7deddc264e82680187fd7b6970852e6de88dadc63d1dfba6b046ae6b) |

The funded USDC transfer path has **not** been verified with a real Varial wallet and Circle faucet-funded testnet USDC in this environment. No private keys are requested or stored by the app.

## Honest project status

- **Live:** U.S. Treasury and New York Fed reference data; Stellar testnet Horizon account, activity, and asset-search calls; testnet Circle-USDC payment preparation and submission endpoints; Varial extension signing integration.
- **Unfinished/unverified:** a funded USDC transfer through an actual Varial wallet; yield data, oracle prices, spreads, trading, and NASDAQ-100 integration.
- **Not implemented:** Soroban contracts, automated rebalancing, smart-account autopilot, MetaMask, agent execution, confidential tokens, and proof verification. The asset watchlist is informational; its yields and deployments are not verified.
- **Limitations:** no authentication, rate limiting, persistent audit log, production deployment, or independent security audit. Payment memos are unsupported. Testnet data/faucets may reset or be rate-limited. Never use mainnet or real funds.

## Checks

Run from `orbityield`:

```sh
npm test
npm run typecheck
npm run build
```

`npm run test:e2e` exercises desktop/mobile navigation and mocked wallet payment flows; it does not send a payment. `npm run test:horizon` creates temporary testnet accounts, submits trustline/account-data setup transactions, checks live Horizon payment rejection cases, and deliberately submits an underfunded transaction that is expected to fail. Read [`orbityield/README.md`](./orbityield/README.md) for payment setup, data sources, API routes, and detailed test behavior.

## Source

This is the public repository: [github.com/irouwakweebere/OrbitYield](https://github.com/irouwakweebere/OrbitYield). The application source and package manifest are in [`orbityield/`](./orbityield/).
