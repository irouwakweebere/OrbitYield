# Agent runbook

Use Node 22.12+. Run `npm install && npm run dev`; `npm test`; `npm run build`. See README for testnet setup, sources, and explicit verification limits. Never introduce fixtures as live values or enable mainnet without separate authorization and a security review. Do not request or store wallet private keys. Treasury/SOFR have live sources, but asset yields, oracle prices, swaps, smart-account autopilot, and ZK privacy remain unimplemented.
