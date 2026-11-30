// AgentStreak — configuration
// Fill in CONTRACT_ADDRESS after the contract is deployed on BSC mainnet.
// Until then the app runs in "not deployed yet" mode: reads and check-in are
// disabled with a clear message, and nothing is faked.
window.AGENTSTREAK_CONFIG = {
  // Deployed on BSC mainnet 2026-11-18 ~18:45 WIB, tx 0x37717f387997caccdd68782628e624fc47d0276f450d3f55366fd59340306baa.
  CONTRACT_ADDRESS: "0x78ab0251c0F9ef0012FC6d99ae26A6e65194d974",

  // Block the contract was deployed in. Used as the fromBlock for the
  // CheckedIn event scan (leaderboard). Set this at deploy time; 0 means
  // "unknown — leaderboard disabled until set".
  DEPLOYMENT_BLOCK: 134305568,

  CHAIN_ID: 56, // BSC mainnet

  // Public BSC RPC endpoints, tried in order (fallback on failure).
  RPC_URLS: [
    "https://bsc-dataseed.bnbchain.org",
    "https://bsc-rpc.publicnode.com",
    "https://rpc-bsc.48.club"
  ],

  // Agent ID (SPACE ID Agent ID, symbol AI) — read-only balanceOf check.
  AGENT_ID_ADDRESS: "0x60b9262456de011f7d15a54cdd8c48baaa8b022f",

  // Exact contract interface (must match the deployed contract).
  // Do not change function names/signatures here without updating the contract.
  CONTRACT_ABI: [
    "function checkIn() external",
    "function currentDay() external view returns (uint256)",
    "function getStreak(address user) external view returns (uint256)",
    "function getTotalCheckIns(address user) external view returns (uint256)",
    "function getLastCheckIn(address user) external view returns (uint256)",
    "function hasCheckedInToday(address user) external view returns (bool)",
    "function totalCheckIns() external view returns (uint256)",
    "function uniqueCheckers() external view returns (uint256)",
    "event CheckedIn(address indexed user, uint256 indexed day, uint256 streak, uint256 totalCheckIns)"
  ],

  AGENT_ID_ABI: [
    "function balanceOf(address account) external view returns (uint256)"
  ],

  // Max blocks per eth_getLogs request (public RPCs cap the range).
  LOGS_BLOCK_CHUNK: 5000,

  LEADERBOARD_TOP_N: 20
};
