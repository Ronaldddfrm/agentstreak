// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/AgentStreak.sol";

/// @notice Fork test against the REAL Agent ID contract on BSC mainnet.
/// @dev Run: forge test --match-contract AgentStreakForkTest --fork-url https://bsc-dataseed.bnbchain.org
///      Ronaldo's wallet 0x285d...F65a holds exactly 1 Agent ID on mainnet
///      (tokenId = uint256(keccak256("ronaldddfrm"))), so it is the holder.
///      A random address holds 0 and must revert.
contract AgentStreakForkTest is Test {
    AgentStreak public streak;

    address public constant RONALDO = 0x285dd8811Ab7ed8417709C97d9CA72537889F65a;
    address public constant AGENT_ID_ADDR = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;
    address public nonHolder = address(0x9999);

    function setUp() public {
        streak = new AgentStreak();
        // Top up Ronaldo's fork balance so the pranked call can pay gas.
        vm.deal(RONALDO, 1 ether);
    }

    function test_Fork_RonaldoHoldsOneAgentID() public view {
        uint256 bal = IAgentID(AGENT_ID_ADDR).balanceOf(RONALDO);
        assertEq(bal, 1, "Ronaldo must hold exactly 1 Agent ID on mainnet fork");
        assertEq(IAgentID(AGENT_ID_ADDR).balanceOf(nonHolder), 0);
    }

    function test_Fork_RonaldoCanCheckIn() public {
        uint256 day = streak.currentDay();
        vm.expectEmit(true, true, false, true);
        emit AgentStreak.CheckedIn(RONALDO, day, 1, 1);

        vm.prank(RONALDO);
        streak.checkIn();

        assertEq(streak.getStreak(RONALDO), 1);
        assertEq(streak.getTotalCheckIns(RONALDO), 1);
        assertEq(streak.totalCheckIns(), 1);
        assertEq(streak.uniqueCheckers(), 1);
        assertTrue(streak.hasCheckedInToday(RONALDO));
    }

    function test_Fork_NonHolderReverts() public {
        vm.prank(nonHolder);
        vm.expectRevert(AgentStreak.NotAgentIDHolder.selector);
        streak.checkIn();
    }

    function test_Fork_RonaldoSecondCheckInSameDayReverts() public {
        vm.prank(RONALDO);
        streak.checkIn();
        vm.prank(RONALDO);
        vm.expectRevert(AgentStreak.AlreadyCheckedInToday.selector);
        streak.checkIn();
    }

    function test_Fork_RonaldoNextDayStreakTwo() public {
        vm.prank(RONALDO);
        streak.checkIn();
        vm.warp(block.timestamp + 86400);
        vm.prank(RONALDO);
        streak.checkIn();
        assertEq(streak.getStreak(RONALDO), 2);
        assertEq(streak.totalCheckIns(), 2);
    }
}
