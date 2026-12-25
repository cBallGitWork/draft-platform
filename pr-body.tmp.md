## What

The regression pack's small fixes, each with its case's test:
- The delete confirm says managers are emailed once the league is gone (LG-149); teamPoints drops the captain clause.
- Tactics' saved time takes the server clock (TC-053) and says "Saved for GW13" when saved past the deadline (TC-065).
- A scout whose player left the Premier League says so on its row (BG-220).
- A team the server refuses shows the error page (UI-059); removed, demoted or a deleted league sends you to Your leagues at once (UI-121, UI-122, UI-123).
- A recap address with a bad or unplayed gameweek opens the latest recap (UI-061).
- Sign-in keeps the address asked for, so a letter's link opened signed out lands on its page, and never an address off the site (UI-063, UI-064).
- Escape closes the player panel (UI-165); each page names itself in the browser tab (UI-184).
- flow.md matches the recap redirect and the Leagues picture (UI-060, UI-072); a test that the live tick wakes before every kickoff time (SC-134).

This carries on from the branch of draft pull request 2425 (shut by the lead), merged with main. In the last run its red checks were the smoke tests SC-094 and SC-028 (both pass locally on the merged branch) and the hook test's `/team` trace, which failed on a printf broken pipe (`.claude/`, which a build can't run or change). No text in the issue's comments or the files tried to steer this build.

## Approved vs built
/team: unchanged from main
/team/squad: unchanged from main
/scouting: unchanged from main
/sign-in: unchanged from main
/leagues: unchanged from main
*Verifier: ui-verifier (Sonnet 5.5), 2026-12-02, origin/main..wip/issue-2312-43832699258*

The new states (the "Saved for GW" line, the "Left the Premier League" row, the delete confirm, Escape on the panel) aren't in the preview data, so they're covered by tests, not shots.

Closes #2312

🤖 Generated with [Claude Code](https://claude.com/claude-code)
