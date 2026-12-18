# OrbitYield

OrbitYield is a Stellar **testnet** dashboard and non-custodial Circle testnet USDC payment prototype. It combines published benchmark data with live Stellar Horizon account, asset-search, activity, and payment-preparation APIs.

**Who it is for:** Stellar developers, testnet users, and judges evaluating an early-stage wallet/payment workflow. This is a demo, not financial advice or a production payment service.

## Features and current status

- Displays published 3-month U.S. Treasury and SOFR observations, plus New York Fed SOFR history.
- Searches Stellar testnet classic assets by code and shows their issuers.
- Connects to Varial, reads Stellar testnet balances and payment history, and prepares/signs/submits a standard Stellar classic Circle USDC payment.
- Refreshes account balances and activity after external funding, such as a Circle faucet transfer.

**Live:** U.S. Treasury and New York Fed reference data; Stellar testnet Horizon account, activity, and asset-search calls; testnet Circle-USDC payment preparation and submission endpoints; Varial extension signing integration.

**Unfinished or unverified:** a funded USDC transfer through an actual Varial wallet; yield data, oracle prices, spreads, trading, and NASDAQ-100 integration.

**Not implemented:** Soroban contracts, automated rebalancing, smart-account autopilot, MetaMask, agent execution, confidential tokens, and proof verification. The asset watchlist is informational; its yields and deployments are not verified.

## How to run

Requires Node.js 22.12+ and npm. From the cloned repository root:

```sh
cd orbityield
npm ci
npm run dev
```

`npm run dev` starts the demo after installation. Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The Express API runs on port 3001, and Vite proxies `/api` requests to it. Keep the terminal open; press `Ctrl+C` to stop both servers.

You can explore the dashboard without a wallet. For payments, use desktop Chrome with [Varial Wallet](https://docs.varialwallet.com/) installed and unlocked, and select **Stellar Testnet**. If Varial is missing, the app displays:

> **Varial Wallet is required**
>
> To connect your wallet and test USDC payments, install the Varial browser extension, unlock it, and switch to Stellar testnet. You can still explore the dashboard without connecting.
>
> [Get Varial Wallet](https://docs.varialwallet.com/)

VS Code's embedded preview cannot access Chrome extensions.

## Prepare a testnet payment

1. Create or import a Stellar testnet account in Varial. Fund both the sender and recipient with test XLM through [Stellar Lab](https://lab.stellar.org/account/fund).
2. Both accounts need a trustline to **Circle testnet USDC**. Follow [Circle's trustline guide](https://developers.circle.com/stablecoins/quickstarts/setup-usdc-trustline-stellar); this prototype does not create trustlines.
3. Get test USDC for the sender from the [Circle faucet](https://faucet.circle.com/) (a CAPTCHA may be required). If funds arrive after connecting the wallet, select **Refresh balances** in the payment preview.
4. Open **Send USDC**, enter the recipient's Stellar G-address and amount, then select **Review payment**. Check the source, destination, amount, issuer, network, fee, and expiry.
5. Select **Sign and send**, verify the same details in Varial, and approve. A rejected signature is not submitted. If submission times out, check the transaction hash before retrying.

Circle testnet USDC issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. See [Circle's transfer guide](https://developers.circle.com/stablecoins/quickstarts/transfer-usdc-stellar). Never enter a private key into this app; the app does not request or store wallet keys.

**Memo limitation:** payments with memos are unsupported. Do not send to a recipient that requires a memo. The API checks the on-chain `config.memo_required` flag, but not every recipient publishes that requirement.

## Stellar network and transaction evidence

This prototype is **hard-coded to Stellar testnet**. Payments use a standard Stellar classic payment operation for Circle testnet USDC. The server validates account state, trustlines, balance, destination capacity, and the memo-required flag before preparing a transaction; the wallet must approve signing. The client also checks that the transaction matches the reviewed values, wallet, and testnet before submission.

There are **no Soroban contracts or contract IDs** in this release. The following successful transactions were emitted by the Horizon smoke test on 2026-12-17. These are setup transactions, **not USDC payments**:

| Operation | Testnet transaction |
| --- | --- |
| Circle USDC trustline setup (account 1) | [daa1a857b8de77d8157fc532d3afad86cd03c72cea3a0c3c9bfd463a36e3bbc8](https://stellar.expert/explorer/testnet/tx/daa1a857b8de77d8157fc532d3afad86cd03c72cea3a0c3c9bfd463a36e3bbc8) |
| Circle USDC trustline setup (account 2) | [135958146e1338995782ce97fde53f1d5aea0d0162484aa50e7765ae3de9bc48](https://stellar.expert/explorer/testnet/tx/135958146e1338995782ce97fde53f1d5aea0d0162484aa50e7765ae3de9bc48) |
| Set temporary memo-required flag | [7db7baf8a8b305c2862b42ef8286279d8aa764a94a493bccbbcc318d24bc1d12](https://stellar.expert/explorer/testnet/tx/7db7baf8a8b305c2862b42ef8286279d8aa764a94a493bccbbcc318d24bc1d12) |
| Clear temporary memo-required flag | [ce7e36cf7deddc264e82680187fd7b6970852e6de88dadc63d1dfba6b046ae6b](https://stellar.expert/explorer/testnet/tx/ce7e36cf7deddc264e82680187fd7b6970852e6de88dadc63d1dfba6b046ae6b) |

A funded USDC transfer through an actual Varial wallet has **not** been verified. Re-running `npm run test:horizon` can create fresh setup evidence, but it writes to the public testnet and consumes test XLM.

## Data sources and API

- **3-month Treasury:** [U.S. Treasury daily par curve JSON](https://home.treasury.gov/api/rates/current.json), using `3_mo` and `effective_date`. This is a published daily observation, not a real-time tick.
- **SOFR value and history:** [New York Fed latest SOFR](https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json) and [last 30 observations](https://markets.newyorkfed.org/api/rates/secured/sofr/last/30.json). Benchmarks are cached for five minutes. If a source fails, its value is unavailable rather than replaced with fixture data.
- **Asset watchlist:** searches Stellar testnet Horizon classic assets by asset code and shows issuers. Anyone can issue an asset with the same code; results are not verified and are not a list of Soroban contracts.
- Watchlist yields, oracle prices, spreads, venues, and deployment status are not verified; no demo yield data is used. NASDAQ-100 is not connected.
- **Live API routes:**
  - `GET /api/health`, `/api/benchmarks`, `/api/sofr-history`, `/api/opportunities`
  - `GET /api/stellar/account/:address`, `/api/stellar/activity/:address`, `/api/stellar/assets?code=USDT` (optional `cursor`)
  - `POST /api/stellar/prepare` with `{ "source": "G...", "destination": "G...", "amount": "1.00" }` (amount is a decimal string)
  - `POST /api/stellar/submit` with `{ "xdr": "..." }` after wallet signing; accepts only a testnet Circle-USDC payment.

## Configuration

No environment variables, API keys, `.env` file, or user credentials are required to run the app. Optional settings:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `API_PORT` | API server and Vite proxy | Change the API port (default `3001`). |
| `HOST` | API server | Change the API bind address (default `127.0.0.1`; only expose it intentionally). |
| `BASE_URL` | Browser and Horizon smoke tests | Override the test URL (default `http://127.0.0.1:3001`). |
| `CHROME_PATH` | `npm run test:e2e` and optional Horizon browser check | Use an installed Chrome/Chromium executable. |
| `CHROME_NO_SANDBOX=1` | Browser tests | Enable Chromium's no-sandbox option when required by the environment. |
| `TEST_BROWSER=1` | `npm run test:horizon` | Include a mocked-wallet mobile browser check. |

Payment submission cannot be switched to mainnet by configuration.

## Security protections

- Helmet sets security response headers and a Content Security Policy. The policy permits only same-origin scripts and API connections, while allowing the Google Fonts resources used by the interface.
- API requests are limited by client IP to 120 requests per 15 minutes. Payment preparation is additionally limited to 10 attempts per 15 minutes, and submission to 5 attempts per 15 minutes. Exceeding a limit returns HTTP 429.
- The JSON request body is capped at 24 KB; malformed and oversized JSON receives explicit 400/413 responses without parser-stack disclosure. Stellar addresses, amounts, asset issuer, network, operations, memo restrictions, balances, trustlines, destination capacity, and signed transaction contents are validated before submission.
- The API and Vite development server bind to loopback by default. Express proxy trust is disabled so client-supplied forwarding headers cannot bypass IP-based limits.

The rate-limit store is in memory and applies only to one running process; it resets on restart and is not shared across instances. A public multi-instance deployment needs a shared rate-limit store, deliberate trusted-proxy configuration, authentication where appropriate, monitoring, and an independent security review. These protections do not make the prototype production-ready.

## Checks and tests

Run these commands from `orbityield`:

```sh
npm test
npm run typecheck
npm run build
```

- `npm run test:e2e` covers desktop/mobile navigation, missing-wallet guidance, account display and balance refresh, chart, search, activity, privacy, payment review, mock signing, rejections, wallet/network changes, and error handling. It uses a mocked Varial bridge and payment endpoints and **does not send a payment**. Start `npm run preview` in another terminal to test at the default URL; when using `npm run dev`, set `BASE_URL` to the Vite URL. If needed, install Chromium with `npx playwright install chromium`.
- `npm test` also checks security headers, malformed/oversized request handling, and verifies that the per-endpoint and general API rate limits return HTTP 429 when exceeded.
- `npm run test:horizon` creates temporary accounts with Friendbot, establishes trustlines, tests memo-required and insufficient-balance rejection cases, and submits one deliberately underfunded transaction expected to fail. It does not send a funded USDC payment. It writes to public testnet and consumes test XLM; run it only against a local API.

## Limitations

This is an unaudited testnet prototype, not a production payment service. There is no authentication, shared/distributed rate-limit store, persistent application audit log, production deployment, or independent security audit. Payment history is public blockchain data. Testnet data and faucets may reset or be rate-limited. Never use mainnet or real funds.

## Source

Public repository: [github.com/irouwakweebere/OrbitYield](https://github.com/irouwakweebere/OrbitYield). The application source and package manifest are in [`orbityield/`](./orbityield/).
