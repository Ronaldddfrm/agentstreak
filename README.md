# AgentStreak — Agent ID Daily Check-in

Daily check-in dApp for Binance Agent ID holders. Holders check in once per
UTC day, build a streak, and compete on a public leaderboard. Gas only — no
payment, no subscription, no token, no mint. The contract never holds user
funds.

Built for the **Binance Agent ID Hackathon** (60,000 USDC prize pool).

## Live deployment

- **Contract (BSC mainnet, chain 56):**
  [`0x78ab0251c0F9ef0012FC6d99ae26A6e65194d974`](https://bscscan.com/address/0x78ab0251c0F9ef0012FC6d99ae26A6e65194d974)
- **Deployed:** 2026-11-18, tx
  [`0x37717f387997caccdd68782628e624fc47d0276f450d3f55366fd59340306baa`](https://bscscan.com/tx/0x37717f387997caccdd68782628e624fc47d0276f450d3f55366fd59340306baa)
- **Website:** https://muse.ai/s/agentstreak-zxk6xh1xlvxbr4t/P8b6AWsU0rDY-NMDEv2tOWoUMjTUtc0-n8vTdwYdLsM
- **Source verified** on Sourcify (exact match) and BscScan.

## How it works

- `checkIn()` — one check-in per address per UTC day (`block.timestamp / 86400`).
  - Reverts `NotAgentIDHolder` if the caller holds 0 Agent IDs.
  - Reverts `AlreadyCheckedInToday` on a second check-in the same UTC day.
  - Streak: `+1` if yesterday was checked in, otherwise reset to `1`.
  - `totalCheckInsByUser += 1`, `totalCheckIns += 1`, and `uniqueCheckers += 1`
    only on an address's **first** check-in ever.
  - Emits `CheckedIn(user, day, streak, totalCheckIns)`.
- View functions: `currentDay()`, `getStreak(user)`, `getTotalCheckIns(user)`,
  `getLastCheckIn(user)`, `hasCheckedInToday(user)` — plus public state
  `totalCheckIns`, `uniqueCheckers`, `lastCheckInDay`, `streak`,
  `totalCheckInsByUser`.
- The frontend leaderboard reads `CheckedIn` events (addresses only — no
  `.ai` name resolution).

## Agent ID integration

- Agent ID contract (BNB Chain, chain 56):
  `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F` — "SPACE ID Agent ID" (`AI`),
  ERC-721, non-transferable (soulbound).
- The contract's **only** external call is a read-only
  `AGENT_ID.balanceOf(msg.sender)` gate in `checkIn()`. It does **not** read
  token IDs, so it does not depend on `ERC721Enumerable` and never needs a
  token ID at all.
- Agent ID is the **gate, not the product**: only addresses holding at least
  one Agent ID can check in. The contract enforces this on-chain; the
  frontend mirrors it with a read-only `balanceOf` call so non-holders get a
  clear explanation instead of a failed transaction.

## Safety — zero privileged functions, zero user funds

- `checkIn()` is **nonpayable** — it accepts no BNB and no tokens.
- The contract **holds no user funds** and has **no withdrawal function**.
- **No owner / admin role at all** — no `Ownable`, no pause, no freeze, no
  upgrade, no allowlist, no tax, no mint. There is no function any privileged
  party could call to move funds, change rules, or block users.
- The only state-changing function is `checkIn()`; everything else is a view.

## Tests

Foundry 1.9.0, Solidity 0.8.24, optimizer on (200 runs).

```shell
forge test                                        # unit tests (mock Agent ID)
forge test --fork-url https://bsc-dataseed.bnbchain.org   # + real fork tests
forge test --gas-report
```

**Results (2026-11-18) — 13 passed, 0 failed:**

| Suite | Tests |
|---|---|
| `test/AgentStreak.t.sol` (unit, mock Agent ID) | 8 passed |
| `test/AgentStreakFork.t.sol` (REAL fork, BSC mainnet) | 5 passed |

## Gas (measured)

| Call | Gas | Cost at 0.05 gwei |
|---|---|---|
| Deployment (CREATE) | 330,090 | 0.0000165045 BNB |
| First `checkIn()` (new user) | ~141,289 | ~0.0000070645 BNB |
| Repeat daily `checkIn()` | ~50,845 | ~0.0000025423 BNB |

## Files

```
├── src/AgentStreak.sol          # the contract
├── test/AgentStreak.t.sol       # 8 unit tests (mock Agent ID)
├── test/AgentStreakFork.t.sol   # 5 fork tests (real BSC Agent ID contract)
├── script/Deploy.s.sol          # deployment script
├── abi/AgentStreak.json         # compiled ABI for the frontend
├── foundry.toml                 # solc 0.8.24, optimizer, BSC RPC endpoint
└── frontend/                    # static dApp (no build step)
    ├── index.html
    ├── app.js
    ├── config.js                # contract address, RPC list, ABIs
    └── styles.css
```

## License

MIT — see [LICENSE](LICENSE).
