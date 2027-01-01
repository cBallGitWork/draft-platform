# 16. Mail

Feature 16 of [SPEC.md](../SPEC.md). Only Craig's answers, from `/grill screens` (16 Oct 2026).

The manager's inbox in the app, as in the companion's Mail and CM's news screen: a dated list of
letters, newest first. It reports; it never advises.

**Contents:** [What it files](#what-it-files) · [Links, Needs you and who it is from](#links-needs-you-and-who-it-is-from)

## What it files

- Its own screen, and also down the side of My team.
- An unread count in the menu.
- The count stops at 99: past it, the menu shows "99+" (Craig, 7 Nov 2026, on #906: "sure keep";
  #2351). `S16.6`
- It files: the next deadline; your results; injury doubts, yours and your next opponent's (from
  Sportmonks' injuries and suspensions, judged in the trial (`spec/20`; Craig, 9 Nov 2026, on
  #1196: "ive heard its not great but lets see"));
  every claim that succeeds, drop and trade in the league (a failed claim only to its manager, `spec/08`); trade offers to and from you; a trade to review, and a blocked trade (`spec/08`); waiver results; every commissioner action
  (an assignment, a rule change, a fixture edit, a team handed on, the auto team
  switched on, a manager joining, removed or leaving (`spec/13`), a score override: `spec/15`), and the admin's actions that change a score,
  a squad or who runs a team;
  draft-day letters (on the clock, pick made); a scout's report being in, the league's weekly recap
  being up (`spec/12`), and a shortlisted player dropped or clearing waivers (`spec/19`); and every
  patch to the site's scoring, to every manager (`spec/14`, 25 Oct 2026). `S16.5`
- A player's injury letter goes out when he becomes a doubt, and again when he's ruled out:
  Saka is doubtful on Tuesday and out on Thursday, so his manager, and whoever meets that team
  next, get two (Craig, 25 Dec 2026, on #4031: "Yes, tell me"). `S16.19`
- He is told of each time: if Sportmonks marks Saka injured, then fit, then injured again before
  one deadline, that is two letters (Craig, 25 Dec 2026, on #4030: "yes one each time becasuse
  its new info"). `S16.20`
- Letters name people by their display name, never their email, so no manager sees another's
  address. A person's display name is filled in from their email, the part before the @, when they
  join, and they can change it later (Craig, 8 Dec 2026, review-gaps grill: "yes" to Claude's recommendation). `S16.11`
- Run waivers now with no claims in files one letter to the whole league; with claims in, their
  own letters tell it ([S08.40](08-between-gameweeks.md); Craig, 24 Dec 2026, on #3410). `S16.17`
- So does an early run that decided no claim, even with claims in that aren't due yet (Craig, 30 Dec
  2026, on #4382). `S16.24`
- Who joined, and whose Away mode went on or off, reach a manager in one letter a day, never one
  each: that day's next news joins the letter he has, which goes back to the top as unread. With
  more than one piece of news it is from the league and links to the table (Craig, 24 Dec 2026, on
  the bots' playtest: "Yes, build it"). `S16.18`
- A cancelled invite files no letter of its own: the removal or leaving already files one (Craig,
  1 Nov 2026: "no"; #914).
- Real-life news: a letter for each real-news note about a player in your squad (`spec/21`).
- The commissioner can send a one-way letter to the whole league. There is still no chat.
- Mail is the league's: it shows the letters of the league picked in the top bar, as every screen
  does, never one inbox across leagues (Craig, 9 Nov 2026: "you select your team at the top menu
  bar, that then loads everything for that league and team"). `S16.1`
- The letter telling a manager he was taken out of a league shows in the Mail of whichever league
  he has picked, unread until he opens it; his other letters from the lost league stay out, and
  nobody else sees it there (Craig, 29 Dec 2026, on #4389: "Yes, build them all"). `S16.21`
- When the commissioner takes a starter off a team and a sub comes in for him
  ([S05.92](05-tactics.md)), a letter to that team's manager, and only him, names the sub (Craig,
  29 Dec 2026: "Yes file all", to "Commissioner takes one of your starters: a sub comes in, but
  nobody tells you who. I'd name him in a letter to you, and only you."). `S16.22`
- When nobody on the bench can come in for that starter and his slot is left empty, the letter tells
  the team's manager so, and only him (Craig, 30 Dec 2026: "Yes", to "Should a manager also get a
  letter when no sub fits and his slot is left empty?"). `S16.23`

## Links, Needs you and who it is from

- A letter ends with one link to where you act on it, such as a trade offer's to Trades (Craig,
  9 Nov 2026). `S16.2`
- Needs you: the letters waiting on you are a lineup to set, a trade offer to you and, for the
  commissioner, a trade to review; Mail and Home's Mail panel both split All | Needs you | Unread
  (Craig, 9 Nov 2026). `S16.3`
- Mail's Needs you lists every letter still waiting on you, however old, as Home does (Craig, 30 Dec
  2026, on #4221: "Everything waiting"). `S16.25`
- A starter flagged doubtful or out (`spec/12` S12.9) is a Needs you letter too, such as "Saka is
  doubtful and starts", opening Tactics; claims waiting are not (Craig, 16 Nov 2026, on #2443).
  `S16.7`
- Home's Needs you also lists, last, each unread letter saying a bid of his failed or a trade offer
  of his, made or received, closed without a deal: turned down, called off, out of time, stopped
  or fallen through once agreed. It stays until he opens it (Craig, 1 Jan 2027: "Yes, build all
  six"). `S16.27`
  - None of them waits on him, so no count moves: Needs you's own, the menu's or Continue's. Mail's
    Needs you leaves them out. On Home, with nothing else there, "Nothing needs you." stands
    above them (the playtest, 1 Jan 2027: a manager read "Needs you (0)"
    over a closed offer as a mistake). `S16.28`
- The deadline letter says how your lineup stands, such as "Lineup set, 1 doubt in your eleven"
  (Craig, 9 Nov 2026: "Yes, show it"). `S16.4`
- A letter leaves Needs you once nothing waits on you any more: the offer is answered or closed,
  the review is over, or the gameweek's deadline has passed. It stays in All (Craig, 14 Nov 2026,
  on #1030). `S16.8`
- A deadline letter is in Needs you only when the lineup needs something: an empty slot, or a
  doubt or an injured player in the eleven (Craig, 14 Nov 2026, on #1030). `S16.9`
- The deadline letter is filed 24 hours before each gameweek's deadline, to every manager with a
  team, every gameweek, whether or not the lineup needs something (Craig, 10 Dec 2026, on #2971).
  `S16.14`
- None goes out for a gameweek whose deadline passes while the league's draft is still running
  ([S09.15](09-season-admin.md); Craig, 23 Dec 2026). `S16.16`
- For an unticked gameweek the deadline letter says that signings shut at the deadline and that the
  gameweek scores nothing (Craig, 30 Dec 2026: "Yes, saying it doesn't count"). `S16.26`
- Once the deadline has passed, the deadline letter reads "GW10 locked Sat 14 Nov, 11:00", with no
  countdown and the lineup line as it locked, still linking to Tactics (Craig, 10 Dec 2026, on
  #2971). `S16.15`
- A letter with nothing to act on links to where the change shows: a rule change to League rules,
  a join or a rename to the league's teams. A letter whose change shows nowhere has no link (Craig,
  14 Nov 2026, on #1030). `S16.10`
- Each other kind of letter links where it is done or shows: a lineup to Tactics, a position to
  the squad, the draft to the draft room, a patch to the patch notes, waivers to Transactions and
  a fixture swap to the table (Craig, 10 Dec 2026, on #2989: "confirmed"). "The draft is over" opens
  the draft report (`S04.84`). `S16.12`
- A letter says who it's from. A team on what it did: its trade offer, counter, accept, and a
  manager joining, leaving or renaming his team ("Rovers XI"). Whoever runs the league on what they
  did, by name and role: a commissioner's letter, an assignment, a rule change, the draft paused,
  a pick made for a team or undone, the order drawn, the start date moved, and a veto ("Ann, the
  commissioner", "Bob, the co-commissioner"; the site's name for the admin). "Your scout" on a
  scout's report, the site's name on a scoring patch, and "The league" on the rest: results,
  doubts, waivers, recaps, deadlines, positions, "You're up next", "The draft is over", and a trade
  that ran out, waits for review, went through, failed or was voted down (Craig, 10 Dec 2026, on
  #2969). `S16.13`
