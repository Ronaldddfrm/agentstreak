// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/AgentStreak.sol";

/// @notice Deployment script for AgentStreak on BSC mainnet (chain 56).
/// @dev NOT run against mainnet yet. Usage (after explicit approval):
///      forge script script/Deploy.s.sol --rpc-url https://bsc-dataseed.bnbchain.org \
///        --broadcast --private-key $PRIVATE_KEY
///      Deployer must be Ronaldo's agentic wallet 0x285d...F65a.
///      No constructor args, no funds sent, no owner/admin.
contract Deploy is Script {
    function run() external returns (AgentStreak) {
        vm.startBroadcast();
        AgentStreak s = new AgentStreak();
        vm.stopBroadcast();
        console.log("AgentStreak deployed at:", address(s));
        console.log("totalCheckIns:", s.totalCheckIns());
        console.log("uniqueCheckers:", s.uniqueCheckers());
        return s;
    }
}
