# 13. Setting up a league

Feature 13 of [SPEC.md](../SPEC.md). Only Craig's answers: `/grill setting up a league`
(20 Oct 2026). Who runs a league is in [15. Admin tools](15-admin-tools.md); this is how one
comes to exist, fills, changes and ends.

**Contents:** [Creating a league](#creating-a-league) · [Teams](#teams) ·
[Who runs it](#who-runs-it) · [Joining](#joining) · [Leaving](#leaving) ·
[Gameweeks](#gameweeks) · [Several leagues](#several-leagues) · [Deleting](#deleting)

## Creating a league

- The admin creates a league and sets its name (up to 30 characters, as a team's; 22 Oct 2026),
  its maximum number of teams (2 to 20) and its commissioner's email. Naming a commissioner who
  has no account yet sends them a sign-in link. `S13.4`
- The maximum starts at 8 teams, whose squads of 16 leave a bench of five (Craig, 23 Dec 2026:
  "maybe set the default to an 8 man league with 5 man benches"). `S13.15`
- The commissioner then ticks the gameweeks the league uses and edits its rules.
- The commissioner can raise or lower the maximum later, never below the teams already there.

## Teams

- A team is made each time a manager is approved, up to the maximum. A team whose manager leaves
  stays, for the commissioner to hand to the next person.
- A team starts as "Team 1", "Team 2" and so on, and its manager renames it. Names are unique
  within the league, up to 30 characters.
- In a team's or league's name, an emoji counts as 1 character, as it looks, in the browser and
  the server alike. Spaces at either end are trimmed. Names differing only in capitals are the same
  name, so "rovers " is refused when "Rovers" exists (Craig, 14 Nov 2026, grill batch 3). `S13.2`
- The admin can name a team's manager directly, from the command line; the commissioner and
  co-commissioner invite instead (22 Oct 2026).

## Who runs it

- The admin is Craig, by his email address set on the server, not a setting in the app. It is
  the only role across the whole platform.
- Commissioner is a role in one league: the same person can be commissioner in one league and a
  manager in another. The commissioner can run a team in the league, joining like anyone, or
  none.
- A league may have one **co-commissioner**, named by the commissioner or the admin, with every
  commissioner power except naming or removing a commissioner or co-commissioner, and deleting
  the league.

## Joining

- An emailed invite names the team it is for, or a new team, and the person joins on first
  sign-in with no approval. It lasts 7 days, and the commissioner can cancel or resend it. An
  invite needs no more guarding than that: if someone joins who shouldn't, the commissioner
  removes them.
- Someone whose invite expired, was cancelled or couldn't be used, and who is in no league, is told
  so on signing in, with why, and to ask the commissioner for a new one (22 Oct 2026).
- A fault while taking up an invite at sign-in still signs the person in, and the invite stays
  open. They see "We couldn't add you to the league just now; open your invite link again" (Craig,
  12 Nov 2026, on #1437). `S13.1`
- The commissioner can switch the league's invite link off, or replace it with a new one; the old
  one then stops working.
- The commissioner approves or refuses each join request. A person has at most one request
  waiting, sees that it is waiting for the commissioner, and gets an email once approved.
  Refusing files no Mail letter.
- Approving a join request, the commissioner gives the person a new team or a team with no
  manager (Craig, 18 Nov 2026: "Pick: new or empty team"). `S13.11`
- In the beta, a sign-in link goes only to emails on the allowed list; the admin adds emails, and
  so do an invite, the live invite link and naming a team's manager (Craig, 22 Oct 2026). The
  invite link lets anyone who opens it sign in to ask to join (`/grill sign-in`): it's a beta,
  and a leak needs no guarding.
- Joining mid-season: "teams probably cant join mid season (unless its a league with splits
  etc.)" (Craig, 22 Oct 2026). A played gameweek's fixtures never change because a team joined;
  leagues with splits are to grill (`docs/to-grill.md`).
- Invites past the email service's daily limit (100 a day for now) wait for the next day, and the
  commissioner is told.

## Leaving

- The admin or the commissioner can remove a manager. A removed manager loses the league at once
  and can be invited back later. The team keeps its name.
- A manager can leave a league themselves. It works like a removal, and files a Mail letter.
- A manager removed or leaving mid-season: his trade offers, sent and received, are cancelled, and
  the other side gets a Mail letter; his waiver claims are withdrawn; his lineup stays, and the
  auto team keeps it legal until a new manager takes over (Craig, 14 Nov 2026, grill batch 2, on
  #2202). `S13.3`
- Being removed or leaving also ends a co-commissioner's role, at once. The commissioner can name
  them again later: "Yes, it ends at once" (Craig, 22 Dec 2026). `S13.14`

## Gameweeks

- The commissioner ticks the gameweeks the league uses, all 38 by default: a league can end early
  or take a break, such as at Christmas.
- A gameweek begins at the league's own deadline, never FPL's: "ours, we arent fpl so stop
  copying them" (Craig, 22 Oct 2026).
- After the season starts, only gameweeks that haven't begun can be ticked or unticked.
- Unticking the last gameweek still to come is refused, so a league always has one left to play:
  "A league can't untick its last gameweek still to come; ending a season early is the admin's
  job" (Craig, 9 Dec 2026, on #3055). `S13.12`
- An unticked gameweek scores nothing and has no head-to-head; its lineups don't matter. Lineups,
  waivers, free agency and trades are locked through it: "when its international break, we lock
  everything and give the league a break" (Craig, 1 Nov 2026), and asked whether that means claims,
  waivers and trades too: "yes".

### Breaks

From the break weeks grill (Craig, 18 Nov 2026).

- A break locks a league's claims, waivers, free agency and trades. Each competition's breaks are
  held as data: FIFA's international windows between two of its rounds ("check fifa calendar"),
  and its own, such as the Bundesliga's winter break. The admin can add or move one. Breaks are
  per competition: a Bundesliga break never locks a Premier League league. `S13.5`
- A league locks on its competition's breaks by default, and the commissioner can switch that off
  ("Yes, on by default"). `S13.6`
- A break locks from the last match before it, "as it lets the international games play out for
  injuries etc", and reopens the Wednesday before the next deadline the league plays, with a
  waiver run then ("wed before deadline"). An unticked gameweek is a break too, with the same
  timing. `S13.7`
- Claims made during a break wait for the reopening run. A trade already accepted and in review
  finishes; no trade can be offered or accepted until the reopening. `S13.8`
- When a break starts, the league gets a Mail letter ("League on break, reopens Wed 25 Nov") and
  Home's deadline strip says "Break · reopens Wed". `S13.9`
- The head-to-head round robin ([9. Season admin](09-season-admin.md)) is drawn over the ticked
  gameweeks only, and a change reshuffles only fixtures not yet played.
- Once a gameweek has begun, its fixtures are fixed: neither the commissioner's edits nor a rule
  change touches them (24 Oct 2026).
- A league made mid-season has no head-to-head fixtures in the gameweeks that began before it
  existed (24 Oct 2026).

## Several leagues

- A manager in several leagues switches between them from a list in the top bar, and the app
  opens the one they used last.
- A league's name on Your leagues opens its League home and makes it the current league, so the
  top bar follows (Craig, 18 Nov 2026: "Yes, switch too"). `S13.10`
- The admin sees every league in the top bar's list, those he has no part in too (Craig,
  9 Dec 2026, on #3031: "yes"). `S13.13`

## Deleting

- The admin or the league's commissioner can delete a league; the co-commissioner can't.
- For 24 hours it can be undone. In that time the league is frozen and hidden from its managers.
  When the admin deletes it, its commissioner still sees it and can undo it (22 Oct 2026).
- After 24 hours it is gone for good, not archived. Only then is each manager told, by email:
  "just delay the deletion email until its actually gone" (24 Oct 2026). An undone deletion
  tells no one.
- Deletion emails past the email service's daily limit wait for the next day, as invites do
  (Craig, 31 Oct 2026).
