# 1. Leagues

Feature 1 of [SPEC.md](../SPEC.md). Only Craig's answers.

- Made for many leagues. In the closed beta Craig creates each league and names its commissioner,
  who runs it from then on. Craig keeps an admin override.
- A league starts from ready-made rules, and the commissioner can edit them, all but the scoring,
  which is the site's for every league (`spec/14`, 25 Oct 2026).
- The first rules' other values (the format, squad size, area limits, tie-breaks and waivers) are
  starting values the commissioner edits, not decisions waiting on Craig: "stop tunneling in on
  first format we will edit later" (Craig, 22 Oct 2026).

## A league with no commissioner

From the grill on #2634 (Craig, 18 Nov 2026).

- A league can be made with no commissioner, as FPL Draft does it: the manager who sets it up acts
  as commissioner until the draft starts, setting the draft date, the rules and the order; then
  the role ends and the settings lock ("FPL Draft's"; "draft date etc would be set by comish
  though"). `S01.1`
- If the manager who set it up leaves before the draft, or is removed, those powers end at once. He
  can hand the role to someone else first (Craig, 23 Dec 2026: "yes" to Claude's recommendation).
  `S01.11`
- If he goes without handing it on, the role passes at once to the manager who joined the league
  first, who can hand it on, as when a commissioner steps down (`S01.5`; Craig, 23 Dec 2026, on
  #3613). `S01.12`
- Whoever takes the role on gets what he had and no more: they run the league until the draft
  starts, then it has no commissioner, as it was made (Craig, 23 Dec 2026, on #3613). `S01.13`
- With no commissioner, the commissioner's letters and Home's to-do list go to every manager in the
  league, with a button to ask to be commissioner. The letters also go to the manager who set the
  league up, even with no team ("Yes, send them too", 19 Nov 2026, on #2724). A job only a
  commissioner can do (pausing the draft, undoing a pick, picking for a team, handing a team on)
  waits until someone takes the role; the admin is the last resort ("imagine if we have 30
  leagues"). `S01.2`
- Any manager can ask to be commissioner at any time, mid-draft included; the league votes on it
  (`S01.6`), and the new commissioner has the powers at once: "allow somebody to be comish still
  incase its needed". `S01.3`
- An ask to be commissioner goes to a league vote, not the admin (Craig, 19 Nov 2026, on #2735:
  "why would an admin ask i cant look after potentially hundreds of leagues"). Like a trade vote,
  the other managers still playing have 24 hours. A majority is most of them (5 of 9 in a 10-team
  league), and the asker is commissioner the moment the 5th votes for. Short of it when the 24
  hours end, the ask fails. In a two-team league it passes at once (Craig, 10 Dec 2026, on
  #2735). `S01.6`
- With only one other manager able to vote, the ask passes at once in a league of any size, as in
  a two-team league (Craig, 24 Dec 2026, on #3284: "Straight away"). `S01.14`
- One vote at a time: while one runs, another manager's letter shows "A vote is running" with no
  button; he can ask once it ends (Craig, 10 Dec 2026, on #2735). `S01.7`
- Each other manager gets a Mail letter, "Ann asks to be commissioner", with For and Against. Like
  trades, nobody sees how it stands, only their own vote, until the result letter (Craig, 10 Dec
  2026, on #2735). `S01.8`
- A win gets the whole league the usual "Ann is now commissioner" letter. A loss is told only to
  Ann, and she can ask again at once (Craig, 10 Dec 2026, on #2735). `S01.9`
- A trade review set to a commissioner veto becomes a league vote while there is no commissioner,
  and stays one until a commissioner changes it. `S01.4`
- A commissioner who steps down passes the role on: to the co-commissioner, or with none, to the
  manager who joined the league first, who can hand it on. So a league has no commissioner only
  when it was made that way: "auto assign to the first person who joined, can always just hand if
  off to another player later". `S01.5`

## The Commissioner section

- Every commissioner tool lives in one Commissioner section, as Fantrax has it, never around the
  site: League settings, Run waivers now, the draft's controls and the Squads tools among them;
  tools built elsewhere move into it ("Fantrax has a commissioner section, that's where these
  things should sit rather than all over the site"; Craig, 10 Dec 2026, on #2865). `S01.10`
- Two stay on the page they belong to, with a link to each in Commissioner: the draft's controls in
  the draft room, and the head-to-head swap in the Table's Fixtures (Craig, 30 Dec 2026: "Leave them
  there"). `S01.15`
