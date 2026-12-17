# Contracts

Placeholder for a future independently audited Soroban policy contract. No deployable contract or execution path exists in this prototype.
# OrbitYield

The application and its `package.json` are in the `orbityield` subfolder. Run npm commands from that folder; running `npm install` in this outer folder causes an `ENOENT` error because there is no app manifest here.

## Windows quick start

Open PowerShell in this folder, then run:

```powershell
cd .\orbityield
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). Keep the terminal open while using the site. Press `Ctrl+C` in that terminal to stop both development servers.

## Check the app

From `orbityield`, run:

```powershell
npm test
npm run typecheck
npm run build
```

For wallet use, install the Varial browser extension from the [official Varial documentation](https://docs.varialwallet.com/), create or select a **Stellar testnet** account, and connect it from OrbitYield. The app is testnet-only. A real payment requires test XLM and Circle testnet USDC/trustlines for the relevant accounts; see [`orbityield/README.md`](./orbityield/README.md) for detailed setup and limitations.

No `.env` file or API credentials are required for local development.
