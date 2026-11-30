# AgentStreak — frontend dApp

Static single-page dApp for the Agent ID Daily Check-in (Idea A).
No backend, no database, no build step. Plain HTML/CSS/JS + ethers v6
from a pinned CDN.

## Files

| File | Purpose |
|---|---|
| `index.html` | Single-page UI: connect, check-in, stats, leaderboard, how-it-works |
| `app.js` | All logic: wallet, Agent ID check, check-in, stats, leaderboard |
| `styles.css` | Styling (dark theme, mobile-friendly) |
| `config.js` | Contract address, RPC list, chain id, ABIs — edit this to point at a deployment |

## Run locally

```bash
cd ~/workspace/agent-id-hackathon/checkin/frontend
python3 -m http.server 8080
# open http://localhost:8080 in a browser with a wallet extension
```

No `npm install`, no build. Any static file server works.

## Point it at the deployed contract

Edit `config.js`:

1. `CONTRACT_ADDRESS` — replace the `0x0000…0000` placeholder with the
   deployed AgentStreak address on BSC mainnet (chain 56).
2. `DEPLOYMENT_BLOCK` — set to the block the contract was deployed in.
   The leaderboard scans `CheckedIn` events from this block; `0` disables it.
3. Nothing else needs changing unless the contract interface changes — the
   ABI in `config.js` must match the deployed contract exactly.

Until the address is set, the app shows a "Contract not deployed yet"
notice and disables check-in, stats and the leaderboard. Nothing is faked.

## How it works (user flow)

1. **Connect wallet** — injected provider only (`window.ethereum`:
   MetaMask, Binance Wallet extension, or a wallet app's built-in browser).
   No QR login, no WalletConnect, no custom pairing, no login session stored.
   If no provider is found, the page explains how to install one.
2. **Agent ID check** — the app calls `balanceOf` on the Agent ID contract
   (`0x60b9262456de011f7d15a54cdd8c48baaa8b022f`, SPACE ID Agent ID, symbol AI).
   If the address holds none, the page explains an Agent ID is required and
   that it can only be claimed in the Binance App (Wallet > homepage banner >
   Agent ID). AgentStreak never claims one for anyone.
3. **Check in** — one `checkIn()` transaction. Before sending, the app shows
   the estimated gas and fee in BNB. The user confirms in their own wallet
   popup — that popup is the confirmation; AgentStreak never auto-sends and
   never bundles extra transfers. `AlreadyCheckedInToday` and
   `NotAgentIDHolder` reverts are shown in plain language. On success the
   page shows the new streak and totals.
4. **Stats** — own streak / total / last check-in day, plus global
   `totalCheckIns` and `uniqueCheckers`, read from the contract.
5. **Leaderboard** — top 20 streaks, aggregated from on-chain `CheckedIn`
   events via `eth_getLogs` (chunked queries against the public BSC RPCs,
   with fallbacks). Addresses only, truncated (e.g. `0x285d…F65a`) — it never
   resolves an address to a `.ai` name. If the logs cannot be read (RPC
   limits/outage), it shows "leaderboard unavailable, try again later".
6. **Network** — if the wallet is not on BSC mainnet (chain 56), a
   switch-network button is offered.

Reads use the public BSC RPCs (with fallbacks):
`https://bsc-dataseed.bnbchain.org`, `https://bsc-rpc.publicnode.com`,
`https://rpc-bsc.48.club`.

## Agent ID integration (for the hackathon submission)

- Agent ID is the **gate, not the product**: only addresses holding at
  least one Agent ID NFT can call `checkIn()`. The contract enforces this
  on-chain (`NotAgentIDHolder`); the frontend mirrors it with a read-only
  `balanceOf` call so non-holders get a clear explanation instead of a
  failed transaction.
- The frontend never looks up a name for an address. The leaderboard shows
  truncated addresses only, per the hackathon red lines.
- No user data is collected or stored. No backend, no analytics, no cookies.

## Contract interface (must match the deployed contract)

```solidity
interface IAgentID { function balanceOf(address account) external view returns (uint256); }
contract AgentStreak {
    address public constant AGENT_ID = 0x60b9262456de011f7d15a54cdd8c48baaa8b022f;
    function checkIn() external;
    function currentDay() external view returns (uint256);
    function getStreak(address user) external view returns (uint256);
    function getTotalCheckIns(address user) external view returns (uint256);
    function getLastCheckIn(address user) external view returns (uint256);
    function hasCheckedInToday(address user) external view returns (bool);
    function totalCheckIns() external view returns (uint256);
    function uniqueCheckers() external view returns (uint256);
    event CheckedIn(address indexed user, uint256 indexed day, uint256 streak, uint256 totalCheckIns);
}
```

## What was tested

- `node --check` on `app.js` and `config.js` (syntax).
- Served with `python3 -m http.server` and loaded in headless Chrome
  (Chrome 157): the placeholder build shows the "Contract not deployed yet"
  notice, the no-wallet instructions, and the "leaderboard unavailable"
  state, with no JS exceptions.
- **Read + write functions tested against the REAL contract** (not a mock):
  the contract worker's `AgentStreak.sol` was compiled with `forge build`
  and deployed on a local anvil chain, with a minimal mock Agent ID contract
  placed at the real Agent ID address (`anvil_setCode`, returns 1 for the
  test holder, 0 otherwise). A Node/ethers-v6 script verified every call
  the frontend makes: `balanceOf` (1 holder / 0 non-holder), `currentDay`,
  `totalCheckIns`, `uniqueCheckers`, `getStreak`, `getTotalCheckIns`,
  `getLastCheckIn`, `hasCheckedInToday`, gas estimation (138,619 gas first
  check-in), `checkIn()` success (streak 1, totals 1), second check-in the
  same day reverting `AlreadyCheckedInToday` (0xd3d38ea7), non-holder
  check-in reverting `NotAgentIDHolder` (0x9ed3633c), and the `CheckedIn`
  `queryFilter` leaderboard aggregation returning the holder's row.
- **Full UI flow tested in headless Chrome** against the same anvil
  deployment (test copy with `config.js` pointed at anvil + an injected
  `window.ethereum`): connect → "✓ Agent ID held" → streak/stats render →
  leaderboard row renders → advance 1 day → gas estimate shown
  (≈0.00006 BNB) → click Check in → "✓ Checked in!" → streak 2 on
  consecutive days, totals 3, leaderboard updates to "2 days", button
  disables as already-checked-in. No JS exceptions.
- Note: in this sandbox, headless Chrome cannot reach the jsDelivr CDN
  (the VM's egress proxy is not usable by Chrome: `ERR_NO_SUPPORTED_PROXIES`),
  so the production page's CDN load was verified with `curl` (HTTP 200 for
  `ethers@6.13.2/dist/ethers.umd.min.js`) and the browser flow test used a
  test-only copy with ethers vendored locally. In a normal browser the pinned
  CDN script loads as usual.
- Still to verify after deployment: set `CONTRACT_ADDRESS` +
  `DEPLOYMENT_BLOCK` in `config.js` and reload against BSC mainnet
  (reads via the public RPCs, real wallet connect, real gas costs).
