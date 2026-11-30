// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AgentStreak — Agent ID Daily Check-in
/// @notice Daily check-in gated on holding a SPACE ID Agent ID (ERC-721, BNB Chain).
/// @dev No funds, no tokens, no mint, no tax, no pause, no freeze, no withdrawal,
///      NO owner/admin role at all. checkIn() is nonpayable and the contract never
///      holds user funds. The only external call is a read-only
///      AGENT_ID.balanceOf(msg.sender) gate.
interface IAgentID {
    function balanceOf(address account) external view returns (uint256);
}

contract AgentStreak {
    IAgentID public constant AGENT_ID = IAgentID(0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F);

    uint256 public totalCheckIns;
    uint256 public uniqueCheckers;
    mapping(address => uint256) public lastCheckInDay;
    mapping(address => uint256) public streak;
    mapping(address => uint256) public totalCheckInsByUser;

    event CheckedIn(address indexed user, uint256 indexed day, uint256 streak, uint256 totalCheckIns);

    error NotAgentIDHolder();
    error AlreadyCheckedInToday();

    /// @notice UTC day number: block.timestamp / 86400.
    function currentDay() public view returns (uint256) {
        return block.timestamp / 86400;
    }

    /// @notice Check in once per UTC day. Requires holding >= 1 Agent ID.
    /// @dev Streak: +1 if yesterday was checked in, else reset to 1.
    function checkIn() external {
        if (AGENT_ID.balanceOf(msg.sender) == 0) revert NotAgentIDHolder();
        uint256 today = currentDay();
        if (lastCheckInDay[msg.sender] == today) revert AlreadyCheckedInToday();

        uint256 newStreak;
        if (lastCheckInDay[msg.sender] == today - 1) {
            newStreak = streak[msg.sender] + 1;
        } else {
            newStreak = 1;
        }

        if (totalCheckInsByUser[msg.sender] == 0) {
            uniqueCheckers += 1;
        }

        streak[msg.sender] = newStreak;
        lastCheckInDay[msg.sender] = today;
        totalCheckInsByUser[msg.sender] += 1;
        totalCheckIns += 1;

        emit CheckedIn(msg.sender, today, newStreak, totalCheckIns);
    }

    function getStreak(address user) external view returns (uint256) {
        return streak[user];
    }

    function getTotalCheckIns(address user) external view returns (uint256) {
        return totalCheckInsByUser[user];
    }

    function getLastCheckIn(address user) external view returns (uint256) {
        return lastCheckInDay[user];
    }

    function hasCheckedInToday(address user) external view returns (bool) {
        return lastCheckInDay[user] == currentDay();
    }
}
