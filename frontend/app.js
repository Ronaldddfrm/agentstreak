// AgentStreak frontend — plain JS + ethers v6, no build step, no backend.
// Injected provider only (window.ethereum). No sessions stored anywhere.
(function () {
  "use strict";

  var CFG = window.AGENTSTREAK_CONFIG || {};
  var CONTRACT_ADDRESS = CFG.CONTRACT_ADDRESS || "0x0000000000000000000000000000000000000000";
  var AGENT_ID_ADDRESS = CFG.AGENT_ID_ADDRESS;
  var CHAIN_ID = CFG.CHAIN_ID || 56;
  var RPC_URLS = CFG.RPC_URLS || [];
  var ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
  var isDeployed = CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS;

  // ---- DOM ----
  function $(id) { return document.getElementById(id); }
  var el = {
    deployNotice: $("deployNotice"), noProviderNotice: $("noProviderNotice"),
    networkBadge: $("networkBadge"), connectBtn: $("connectBtn"), connectBtn2: $("connectBtn2"),
    walletEmpty: $("walletEmpty"), walletConnected: $("walletConnected"),
    addressText: $("addressText"), copyAddressBtn: $("copyAddressBtn"),
    agentIdStatus: $("agentIdStatus"), notHolderNote: $("notHolderNote"),
    checkinArea: $("checkinArea"), streakNumber: $("streakNumber"),
    todayStatus: $("todayStatus"), gasEstimate: $("gasEstimate"),
    gasAmount: $("gasAmount"), feeAmount: $("feeAmount"),
    checkInBtn: $("checkInBtn"), checkinMessage: $("checkinMessage"),
    statMyStreak: $("statMyStreak"), statMyTotal: $("statMyTotal"),
    statLastDay: $("statLastDay"), statGlobalTotal: $("statGlobalTotal"),
    statUnique: $("statUnique"), statCurrentDay: $("statCurrentDay"),
    statsNote: $("statsNote"), refreshBtn: $("refreshBtn"),
    leaderboardState: $("leaderboardState"), leaderboardList: $("leaderboardList"),
    refreshBoardBtn: $("refreshBoardBtn"),
    networkText: $("networkText"), switchNetworkBtn: $("switchNetworkBtn"),
    contractAddressText: $("contractAddressText")
  };

  // ---- State ----
  var browserProvider = null; // ethers BrowserProvider (wallet)
  var signer = null;
  var userAddress = null;
  var walletContract = null; // contract via signer (for checkIn)
  var readProvider = null;   // JsonRpcProvider over public RPCs (for reads)
  var readContract = null;
  var agentIdContract = null;
  var isHolder = false;
  var currentChainId = null;

  el.contractAddressText.textContent = isDeployed ? CONTRACT_ADDRESS : "not deployed yet (placeholder in config.js)";
  if (!isDeployed) el.deployNotice.hidden = false;

  function truncate(addr) {
    return addr ? addr.slice(0, 6) + "…" + addr.slice(-4) : "";
  }

  function setMessage(text, kind) {
    el.checkinMessage.textContent = text || "";
    el.checkinMessage.className = "message" + (kind ? " message-" + kind : "");
  }

  // ---- Read provider with RPC fallback ----
  async function makeReadProvider() {
    for (var i = 0; i < RPC_URLS.length; i++) {
      try {
        var p = new ethers.JsonRpcProvider(RPC_URLS[i], CHAIN_ID);
        await p.getBlockNumber(); // liveness probe
        return p;
      } catch (e) { /* try next RPC */ }
    }
    throw new Error("All public BSC RPCs unreachable");
  }

  async function initReadContracts() {
    if (readProvider) return;
    readProvider = await makeReadProvider();
    if (isDeployed) {
      readContract = new ethers.Contract(CONTRACT_ADDRESS, CFG.CONTRACT_ABI, readProvider);
    }
    agentIdContract = new ethers.Contract(AGENT_ID_ADDRESS, CFG.AGENT_ID_ABI, readProvider);
  }

  // ---- Wallet ----
  function hasProvider() { return typeof window.ethereum !== "undefined"; }

  async function connectWallet() {
    if (!hasProvider()) {
      el.noProviderNotice.hidden = false;
      return;
    }
    el.noProviderNotice.hidden = true;
    try {
      browserProvider = new ethers.BrowserProvider(window.ethereum);
      var accounts = await browserProvider.send("eth_requestAccounts", []);
      if (!accounts || !accounts.length) throw new Error("No account returned");
      userAddress = accounts[0];
      signer = await browserProvider.getSigner();
      var net = await browserProvider.getNetwork();
      currentChainId = Number(net.chainId);
      if (isDeployed) walletContract = new ethers.Contract(CONTRACT_ADDRESS, CFG.CONTRACT_ABI, signer);
      renderWallet();
      await refreshAll();
    } catch (e) {
      setMessage("Could not connect wallet: " + friendlyError(e), "error");
    }
  }

  async function switchToBsc() {
    if (!hasProvider()) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x38" }] // 56
      });
    } catch (e) {
      // 4902 = chain not added to the wallet; add it, then the user can switch.
      if (e && e.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: "0x38", chainName: "BNB Smart Chain",
              nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
              rpcUrls: RPC_URLS, blockExplorerUrls: ["https://bscscan.com"]
            }]
          });
        } catch (e2) { setMessage("Could not add BSC network: " + friendlyError(e2), "error"); }
      } else {
        setMessage("Could not switch network: " + friendlyError(e), "error");
      }
    }
  }

  function renderWallet() {
    el.walletEmpty.hidden = true;
    el.walletConnected.hidden = false;
    el.addressText.textContent = userAddress;
    el.networkBadge.textContent = currentChainId === CHAIN_ID
      ? "BSC mainnet" : ("Wrong network (chain " + currentChainId + ")");
    el.networkBadge.className = "badge " + (currentChainId === CHAIN_ID ? "badge-ok" : "badge-warn");
    el.networkText.textContent = currentChainId === CHAIN_ID
      ? "Connected to BSC mainnet (chain 56)."
      : "You are on chain " + currentChainId + ". AgentStreak runs on BSC mainnet (chain 56) — switch networks to check in.";
    el.switchNetworkBtn.hidden = currentChainId === CHAIN_ID;
  }

  // ---- Agent ID holder check ----
  async function checkAgentId() {
    try {
      await initReadContracts();
      var bal = await agentIdContract.balanceOf(userAddress);
      isHolder = bal > 0n;
      el.agentIdStatus.innerHTML = isHolder
        ? '<span class="ok">✓ Agent ID held</span> <span class="muted">(' + bal.toString() + ' held)</span>'
        : '<span class="warn">✕ No Agent ID on this address</span>';
      el.notHolderNote.hidden = isHolder;
      el.checkinArea.hidden = !isHolder;
    } catch (e) {
      el.agentIdStatus.innerHTML = '<span class="warn">Could not verify Agent ID (network error). Try refreshing.</span>';
      el.checkinArea.hidden = true;
    }
  }

  // ---- Stats ----
  async function loadStats() {
    if (!isDeployed) {
      el.statsNote.textContent = "Stats unlock once the contract is deployed.";
      return;
    }
    try {
      await initReadContracts();
      var c = readContract;
      var currentDay = await c.currentDay();
      var total = await c.totalCheckIns();
      var unique = await c.uniqueCheckers();
      el.statCurrentDay.textContent = currentDay.toString();
      el.statGlobalTotal.textContent = total.toString();
      el.statUnique.textContent = unique.toString();
      if (userAddress) {
        var streak = await c.getStreak(userAddress);
        var myTotal = await c.getTotalCheckIns(userAddress);
        var lastDay = await c.getLastCheckIn(userAddress);
        var today = await c.hasCheckedInToday(userAddress);
        el.statMyStreak.textContent = streak.toString();
        el.statMyTotal.textContent = myTotal.toString();
        el.statLastDay.textContent = lastDay.toString() === "0" ? "never" : lastDay.toString();
        el.streakNumber.textContent = streak.toString();
        el.todayStatus.textContent = today
          ? "✓ You have already checked in today. Come back tomorrow to keep the streak."
          : "You have not checked in today yet.";
        el.checkInBtn.disabled = today;
        el.checkInBtn.textContent = today ? "Already checked in today" : "Check in today";
        await updateGasEstimate(today);
      }
      el.statsNote.textContent = "";
    } catch (e) {
      el.statsNote.textContent = "Could not load stats (network error). Try refreshing.";
    }
  }

  // ---- Gas estimate (shown BEFORE any send; wallet popup is the confirmation) ----
  async function updateGasEstimate(alreadyCheckedIn) {
    el.gasEstimate.hidden = true;
    if (alreadyCheckedIn || !walletContract || !signer) return;
    try {
      var gas = await walletContract.checkIn.estimateGas();
      var feeData = await browserProvider.getFeeData();
      var gasPrice = feeData.gasPrice || 0n;
      var feeWei = gas * gasPrice;
      el.gasAmount.textContent = gas.toString() + " gas";
      el.feeAmount.textContent = "≈ " + ethers.formatEther(feeWei) + " BNB";
      el.gasEstimate.hidden = false;
    } catch (e) {
      // Estimation fails when the call would revert (e.g. already checked in
      // or not a holder) — surface the plain-language reason instead.
      var msg = friendlyError(e);
      if (msg) el.todayStatus.textContent = msg;
    }
  }

  // ---- Check-in ----
  async function doCheckIn() {
    if (!walletContract || !signer || !userAddress) return;
    if (currentChainId !== CHAIN_ID) {
      setMessage("Switch to BSC mainnet first.", "error");
      return;
    }
    if (!isHolder) {
      setMessage("This address holds no Agent ID, so it cannot check in.", "error");
      return;
    }
    el.checkInBtn.disabled = true;
    setMessage("Confirm the transaction in your wallet. Nothing is sent until you approve it there.", "");
    try {
      var tx = await walletContract.checkIn(); // user confirms in wallet popup
      setMessage("Transaction sent (" + truncate(tx.hash) + "). Waiting for confirmation…", "");
      var receipt = await tx.wait();
      if (receipt.status !== 1n && receipt.status !== 1) throw new Error("Transaction failed on-chain");
      setMessage("✓ Checked in! Your streak and totals are updated below.", "ok");
      await refreshAll();
    } catch (e) {
      setMessage(friendlyError(e), "error");
    } finally {
      el.checkInBtn.disabled = false;
    }
  }

  function friendlyError(e) {
    // ethers v6 surfaces custom-error reverts as "execution reverted (unknown
    // custom error)" with the 4-byte selector in `data` — the error NAME is
    // not in the message, so match both the name and the selector.
    //   NotAgentIDHolder()      -> 0x9ed3633c
    //   AlreadyCheckedInToday() -> 0xd3d38ea7
    var raw = (e && (e.reason || e.message || e.shortMessage || String(e))) || "Unknown error";
    var s = String(raw) + " " + String((e && (e.data || (e.error && e.error.data))) || "");
    // User rejected in their own wallet.
    if (/user rejected|user denied|rejected the request/i.test(s)) return "You cancelled the transaction in your wallet. Nothing was sent.";
    // Contract custom errors / revert strings.
    if (/AlreadyCheckedInToday|0xd3d38ea7/i.test(s)) return "You have already checked in today. Come back tomorrow to keep the streak.";
    if (/NotAgentIDHolder|0x9ed3633c/i.test(s)) return "This address holds no Agent ID, so it cannot check in.";
    if (/execution reverted/i.test(s)) return "The check-in was rejected by the contract: " + String(raw);
    return String(raw).length > 300 ? String(raw).slice(0, 300) + "…" : String(raw);
  }

  // ---- Leaderboard (from CheckedIn events; never fake data) ----
  async function loadLeaderboard() {
    el.leaderboardList.hidden = true;
    el.leaderboardList.innerHTML = "";
    if (!isDeployed) {
      el.leaderboardState.textContent = "Leaderboard unavailable — contract not deployed yet.";
      return;
    }
    if (!CFG.DEPLOYMENT_BLOCK) {
      el.leaderboardState.textContent = "Leaderboard unavailable — deployment block not set in config.js yet.";
      return;
    }
    el.leaderboardState.textContent = "Loading…";
    try {
      await initReadContracts();
      var latest = await readProvider.getBlockNumber();
      var from = CFG.DEPLOYMENT_BLOCK;
      var chunk = CFG.LOGS_BLOCK_CHUNK || 5000;
      var streakByUser = new Map();
      // Chunked scan: public RPCs cap eth_getLogs ranges.
      for (var start = from; start <= latest; start += chunk) {
        var end = Math.min(start + chunk - 1, latest);
        var events = await readContract.queryFilter(readContract.filters.CheckedIn(), start, end);
        for (var i = 0; i < events.length; i++) {
          var ev = events[i];
          streakByUser.set(ev.args.user.toLowerCase(), {
            address: ev.args.user,
            streak: Number(ev.args.streak)
          });
        }
      }
      var rows = Array.from(streakByUser.values())
        .sort(function (a, b) { return b.streak - a.streak; })
        .slice(0, CFG.LEADERBOARD_TOP_N || 20);
      if (!rows.length) {
        el.leaderboardState.textContent = "No check-ins yet.";
        return;
      }
      el.leaderboardState.textContent = "";
      rows.forEach(function (row, idx) {
        var li = document.createElement("li");
        var rank = document.createElement("span"); rank.className = "lb-rank"; rank.textContent = "#" + (idx + 1);
        var addr = document.createElement("code"); addr.className = "address"; addr.textContent = truncate(row.address);
        var st = document.createElement("span"); st.className = "lb-streak"; st.textContent = row.streak + (row.streak === 1 ? " day" : " days");
        li.appendChild(rank); li.appendChild(addr); li.appendChild(st);
        el.leaderboardList.appendChild(li);
      });
      el.leaderboardList.hidden = false;
    } catch (e) {
      // RPC limits / outages: say so plainly, never show invented rows.
      el.leaderboardState.textContent = "Leaderboard unavailable, try again later. (Could not read on-chain event logs: " + friendlyError(e) + ")";
    }
  }

  async function refreshAll() {
    if (userAddress) await checkAgentId();
    await loadStats();
    await loadLeaderboard();
  }

  // ---- Events ----
  el.connectBtn.addEventListener("click", connectWallet);
  el.connectBtn2.addEventListener("click", connectWallet);
  el.checkInBtn.addEventListener("click", doCheckIn);
  el.refreshBtn.addEventListener("click", loadStats);
  el.refreshBoardBtn.addEventListener("click", loadLeaderboard);
  el.switchNetworkBtn.addEventListener("click", switchToBsc);
  el.copyAddressBtn.addEventListener("click", function () {
    if (userAddress && navigator.clipboard) navigator.clipboard.writeText(userAddress);
  });

  if (hasProvider()) {
    window.ethereum.on("accountsChanged", function (accs) {
      if (!accs || !accs.length) { location.reload(); return; }
      userAddress = accs[0];
      signer = null;
      browserProvider.getSigner().then(function (s) { signer = s; });
      renderWallet();
      refreshAll();
    });
    window.ethereum.on("chainChanged", function () { location.reload(); });
  } else {
    el.noProviderNotice.hidden = false;
  }

  // Load public stats + leaderboard even before a wallet connects.
  loadStats();
  loadLeaderboard();
})();
