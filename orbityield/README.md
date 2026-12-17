# OrbitYield — Stellar testnet release

OrbitYield connects live official benchmark data to a non-custodial **Stellar testnet USDC payment** flow. This is not a mainnet or production-ready release.

## Run locally

Requires Node.js 22.12 or later and npm. Install the [Varial browser extension](https://docs.varialwallet.com/), unlock it, and select **Stellar testnet**.

```sh
npm install
npm run dev
# open the Vite URL printed in the terminal
npm test
npm run build
```

For a stable single-origin preview, run `npm run preview` and open port 3001; this builds and serves the client and API together. In development, Vite listens on port 5173 and the Express API on port 3001. It is hard-coded to testnet; no environment variable can switch payment submission to mainnet. The Vite proxy forwards `/api` to the API. No wallet keys or Supabase credentials are used by the server.

## Send a testnet payment

1. Create or import a testnet account in Varial. Fund **both sender and recipient** with testnet XLM through [Stellar Lab](https://lab.stellar.org/account/fund).
2. Both accounts must establish a trustline to **Circle testnet USDC**. Follow [Circle's trustline guide](https://developers.circle.com/stablecoins/quickstarts/setup-usdc-trustline-stellar). This prototype does not create trustlines.
3. Obtain testnet USDC for the sender from the [Circle faucet](https://faucet.circle.com/) (may require a CAPTCHA).
4. Connect Varial in OrbitYield; open Payments, enter the recipient G-address and amount, then select Review payment. The API checks live Horizon account state and trustline capacity.
5. This app does not support payment memos. Do not send to recipients that require one. The API checks the on-chain `config.memo_required` flag, but not every recipient publishes that requirement. Inspect the exact amount, destination, Circle issuer, network and fee. Select **Sign and send**, verify details again in Varial, then approve. On success, follow the explorer link. A transaction is not submitted if you reject signing. If submission times out, check the displayed hash before retrying.

Circle testnet issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. See [Circle's transfer guide](https://developers.circle.com/stablecoins/quickstarts/transfer-usdc-stellar). Never enter a private key into this app.

## Data and scope

- **3-month Treasury**: [U.S. Treasury daily par curve JSON](https://home.treasury.gov/api/rates/current.json), using the `3_mo` field and `effective_date`. This is a published daily observation, not a real-time tick.
- **SOFR chart**: [New York Fed last 30 SOFR observations](https://markets.newyorkfed.org/api/rates/secured/sofr/last/30.json), ordered by publication date, with a range-adjusted vertical axis. Each observation is equally spaced; line segments connect published values without implying additional observations.
- **SOFR**: [New York Fed latest SOFR observation](https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json). Benchmarks are cached for five minutes. If a source fails, the value is unavailable, not silently replaced with a fixture.
- The watchlist search queries live Horizon classic assets on Stellar testnet by exact asset code (lowercase is tried first, then uppercase if there are no matches). It shows each issuer and paginates results. Anyone can issue assets with the same code; results are not verified and are not a list of Soroban-only contracts.
- Horizon account balances, transaction submission and payment history are live testnet calls. Payment history is public blockchain data; it is not a private or immutable application audit log.
- The asset list is a watchlist only. Yields, oracle prices, spreads, venues and even deployment status are **not verified** and are shown as unavailable. NASDAQ-100 is not connected. No demo yields are used.
- Automated rebalancing, Smart Account Kit, MetaMask, agent execution, contract execution, confidential tokens, and proof verification are **not implemented**. Payment uses a standard Stellar classic payment operation, not a Soroban invocation. Only the Varial desktop extension is integrated.
- The server constructs a payment and checks trustlines, available USDC, recipient capacity and the on-chain memo-required flag. Memos are not supported; recipients may require one without publishing the flag. The client independently checks the XDR against the entered values before review, checks the active wallet and testnet passphrase, and verifies the signed transaction hash matches the reviewed hash. Stellar itself enforces validity; account balances, fees and trustlines can change between review and submission. The wallet's final approval is required.
- This is unaudited software with no authentication, rate limiting, durable audit database, production deployment, or independent security review. Do not use for mainnet or real funds. Public testnet may reset and faucets may limit usage.

## API

- `GET /api/health`, `/api/benchmarks`, `/api/sofr-history`, `/api/opportunities`
- `GET /api/stellar/account/:address`, `/api/stellar/activity/:address`, `/api/stellar/assets?code=USDT` (optional `cursor`)
- `POST /api/stellar/prepare` with `{ source, destination, amount }` (amount as a decimal string)
- `POST /api/stellar/submit` with `{ xdr }` after wallet signing; only testnet Circle-USDC payment operations are accepted.

## Verification and tests

- `npm run typecheck`, `npm test`, and `npm run build` check types, decimal calculations and the build.
- With the preview running, install Chromium with `npx playwright install chromium` and run `npm run test:e2e`. The test uses a **mock Varial message bridge and mocked payment endpoints**, generates temporary keys, and never submits a transfer. It covers desktop/mobile navigation, account display, chart, search, activity, privacy, review, cryptographic mock signing, rejections, account/network changes, changed transaction detection, and confirmation/error handling. Set `CHROME_PATH` if Chromium is installed elsewhere.
- With the preview running, `npm run test:horizon` creates two new testnet accounts using Friendbot, adds Circle testnet USDC trustlines, tests memo-required and insufficient-balance rejection, and **submits one deliberately underfunded signed testnet transaction** to verify it is rejected. It uses no real funds or user keys, but writes to the public testnet and consumes test XLM. Set `TEST_BROWSER=1` to also exercise the mobile UI with a mocked wallet connected to the newly created real testnet account.
- A complete **funded USDC transfer through an actual Varial extension has not been tested** in this environment. Circle faucet funds and a user-controlled extension are still needed for that final end-to-end test. This remains an unaudited testnet prototype, not a mainnet-ready payment app.
