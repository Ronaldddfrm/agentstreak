// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/AgentStreak.sol";

/// @notice Minimal mock of the Agent ID ERC-721 balanceOf gate.
/// @dev In setUp the test etches this contract's runtime code onto the real
///      Agent ID address (0x60b9...022f) so AgentStreak's hardcoded constant
///      points at controllable code. Calls to setBalance go through the
///      etched address, so storage lives at the Agent ID address.
contract MockAgentID {
    mapping(address => uint256) public balances;

    function balanceOf(address account) external view returns (uint256) {
        return balances[account];
    }

    function setBalance(address account, uint256 amount) external {
        balances[account] = amount;
    }
}

contract AgentStreakTest is Test {
    AgentStreak public streak;
    MockAgentID public mock;

    address public constant AGENT_ID_ADDR = 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;

    address public holder1 = address(0x1111);
    address public holder2 = address(0x2222);
    address public holder3 = address(0x3333);
    address public nonHolder = address(0x9999);

    // Fixed "today": 2026-11-18 00:00:00 UTC (day 208... whatever block.timestamp/86400 gives).
    uint256 public constant T0 = 1763424000;

    function setUp() public {
        streak = new AgentStreak();
        mock = new MockAgentID();
        // Etch mock code onto the real Agent ID address.
        vm.etch(AGENT_ID_ADDR, address(mock).code);
        // Set balances via the etched address (storage lives there).
        MockAgentID(AGENT_ID_ADDR).setBalance(holder1, 1);
        MockAgentID(AGENT_ID_ADDR).setBalance(holder2, 1);
        MockAgentID(AGENT_ID_ADDR).setBalance(holder3, 1);
        MockAgentID(AGENT_ID_ADDR).setBalance(nonHolder, 0);
        vm.warp(T0);
    }

    // (1) non-holder check-in reverts NotAgentIDHolder
    function test_NonHolderReverts() public {
        vm.prank(nonHolder);
        vm.expectRevert(AgentStreak.NotAgentIDHolder.selector);
        streak.checkIn();
    }

    // (2) holder first check-in succeeds, streak = 1, totals update, event emitted
    function test_FirstCheckIn() public {
        uint256 day = streak.currentDay();
        assertEq(day, T0 / 86400);

        vm.expectEmit(true, true, false, true);
        emit AgentStreak.CheckedIn(holder1, day, 1, 1);

        vm.prank(holder1);
        streak.checkIn();

        assertEq(streak.getStreak(holder1), 1);
        assertEq(streak.streak(holder1), 1);
        assertEq(streak.getTotalCheckIns(holder1), 1);
        assertEq(streak.totalCheckInsByUser(holder1), 1);
        assertEq(streak.totalCheckIns(), 1);
        assertEq(streak.uniqueCheckers(), 1);
        assertEq(streak.getLastCheckIn(holder1), day);
        assertEq(streak.lastCheckInDay(holder1), day);
        assertTrue(streak.hasCheckedInToday(holder1));
    }

    // (3) second check-in same day reverts AlreadyCheckedInToday
    function test_SecondCheckInSameDayReverts() public {
        vm.prank(holder1);
        streak.checkIn();

        vm.prank(holder1);
        vm.expectRevert(AgentStreak.AlreadyCheckedInToday.selector);
        streak.checkIn();

        // State unchanged by the reverted call.
        assertEq(streak.getStreak(holder1), 1);
        assertEq(streak.totalCheckIns(), 1);
    }

    // (4) check-in next day increments streak to 2
    function test_NextDayIncrementsStreak() public {
        vm.prank(holder1);
        streak.checkIn();

        vm.warp(T0 + 86400);
        assertFalse(streak.hasCheckedInToday(holder1));

        vm.prank(holder1);
        streak.checkIn();

        assertEq(streak.getStreak(holder1), 2);
        assertEq(streak.getTotalCheckIns(holder1), 2);
        assertEq(streak.totalCheckIns(), 2);
        assertEq(streak.uniqueCheckers(), 1);
        assertTrue(streak.hasCheckedInToday(holder1));
    }

    // (5) skipping a day resets streak to 1
    function test_SkipDayResetsStreak() public {
        vm.prank(holder1);
        streak.checkIn();

        vm.warp(T0 + 86400);
        vm.prank(holder1);
        streak.checkIn();
        assertEq(streak.getStreak(holder1), 2);

        // Skip one full day (no check-in on day +2), check in on day +3.
        vm.warp(T0 + 3 * 86400);
        vm.prank(holder1);
        streak.checkIn();

        assertEq(streak.getStreak(holder1), 1);
        assertEq(streak.getTotalCheckIns(holder1), 3);
        assertEq(streak.totalCheckIns(), 3);
        assertEq(streak.uniqueCheckers(), 1);
    }

    // (6) uniqueCheckers counts distinct addresses only
    function test_UniqueCheckersCountsDistinctOnly() public {
        vm.prank(holder1);
        streak.checkIn();
        assertEq(streak.uniqueCheckers(), 1);

        vm.prank(holder2);
        streak.checkIn();
        assertEq(streak.uniqueCheckers(), 2);

        vm.prank(holder3);
        streak.checkIn();
        assertEq(streak.uniqueCheckers(), 3);
        assertEq(streak.totalCheckIns(), 3);

        // holder1 checks in again next day: total rises, unique does not.
        vm.warp(T0 + 86400);
        vm.prank(holder1);
        streak.checkIn();
        assertEq(streak.uniqueCheckers(), 3);
        assertEq(streak.totalCheckIns(), 4);
    }

    // (7) all view functions return correct values
    function test_ViewFunctions() public {
        // Before any check-in: zeros / false.
        assertEq(streak.currentDay(), T0 / 86400);
        assertEq(streak.getStreak(holder1), 0);
        assertEq(streak.getTotalCheckIns(holder1), 0);
        assertEq(streak.getLastCheckIn(holder1), 0);
        assertFalse(streak.hasCheckedInToday(holder1));
        assertEq(streak.totalCheckIns(), 0);
        assertEq(streak.uniqueCheckers(), 0);

        vm.prank(holder1);
        streak.checkIn();

        assertEq(streak.getStreak(holder1), 1);
        assertEq(streak.getTotalCheckIns(holder1), 1);
        assertEq(streak.getLastCheckIn(holder1), T0 / 86400);
        assertTrue(streak.hasCheckedInToday(holder1));

        // Another user who never checked in still reads zero/false.
        assertEq(streak.getStreak(holder2), 0);
        assertEq(streak.getTotalCheckIns(holder2), 0);
        assertEq(streak.getLastCheckIn(holder2), 0);
        assertFalse(streak.hasCheckedInToday(holder2));

        // Next day: hasCheckedInToday flips false, streak/last persist.
        vm.warp(T0 + 86400);
        assertFalse(streak.hasCheckedInToday(holder1));
        assertEq(streak.getStreak(holder1), 1);
        assertEq(streak.getLastCheckIn(holder1), T0 / 86400);
        assertEq(streak.currentDay(), T0 / 86400 + 1);
    }

    // (8) gas cost per checkIn is reported via --gas-report; this test
    //     records first vs repeat check-in gas for the report.
    function test_GasFirstAndRepeatCheckIn() public {
        vm.prank(holder1);
        streak.checkIn(); // first check-in (cold storage, uniqueCheckers +1)

        vm.warp(T0 + 86400);
        vm.prank(holder1);
        streak.checkIn(); // repeat check-in (warm storage)
    }
}
