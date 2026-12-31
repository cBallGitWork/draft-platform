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
- That first email says he is running the league, by its name, before the sign-in link (Craig,
  30 Dec 2026: "Yes, name the league"). `S13.24`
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
  name, so "rovers " is refused when "Rovers" exists (Craig, 14 Nov 2026, grill batch 3). Invisible
  characters are ignored when names are compared, so "Rovers" with a zero-width space in it is
  refused when "Rovers" exists; the name is kept as typed (Craig, 24 Dec 2026, on #3732: "Refuse
  it as taken"). An accent typed as one character or as a letter and a combining mark is the
  same name, so a second "Café" is refused either way (as built for #3069). A name of only invisible characters, such as a zero-width space, is refused as
  blank, as one of only spaces is, and so is any other text typed on the site, such as a Mail or
  feedback (as built for #3068; 24 Dec 2026, on #3737). `S13.2`
- The admin can name a team's manager directly, from the command line; the commissioner and
  co-commissioner invite instead (22 Oct 2026).

## Who runs it

- The admin is Craig, by his email address set on the server, not a setting in the app. It is
  the only role across the whole platform.
- Commissioner is a role in one league: the same person can be commissioner in one league and a
  manager in another. The commissioner can run a team in the league, joining like anyone, or
  none.
- A commissioner with no team has a "Make your team" button on My team, which makes it in one press
  with no request to approve; one who only runs the league can ignore it (Craig, 30 Dec 2026: 'A
  "Make your team" button'). `S13.23`
- A league may have one **co-commissioner**, named by the commissioner or the admin, with every
  commissioner power except naming or removing a commissioner or co-commissioner, and deleting
  the league.
- When a commissioner hands the league to someone else, the co-commissioner stays on, and the new
  commissioner can change that later (Craig, 24 Dec 2026, on #1975: "Priya stays on"). `S13.17`
- When the league is handed to the co-commissioner, the co-commissioner spot is left empty, and
  the new commissioner names one if he wants (Craig, 24 Dec 2026, on #3735: "It's empty").
  `S13.18`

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
- The invite link's page names the commissioner by display name (`S16.11`), never by email (Craig,
  25 Dec 2026: "Yes, ship both", to showing the commissioner's name instead of their email to
  someone who isn't in the league yet). `S13.19`
- In the beta, a sign-in link goes only to emails on the allowed list; the admin adds emails, and
  so do an invite, the live invite link and naming a team's manager (Craig, 22 Oct 2026). The
  invite link lets anyone who opens it sign in to ask to join (`/grill sign-in`): it's a beta,
  and a leak needs no guarding.
- Joining mid-season: "teams probably cant join mid season (unless its a league with splits
  etc.)" (Craig, 22 Oct 2026). A played gameweek's fixtures never change because a team joined;
  leagues with splits are to grill (`docs/to-grill.md`).
- Taking up an invite makes its league the current one, as pressing a league on Your leagues does
  (`S13.10`), so the site opens there; joining any other way leaves the current league as it was
  (Craig, 29 Dec 2026, on #4388: "Yes, build them all", to "I'd open the league the invite is
  for"). `S13.20`
- With invites to more than one league, signing in opens the league of the newest (Craig, 30 Dec
  2026, on #4398: "The newest invite"). `S13.21`
- An invite sent again counts from when it was last sent: the last email to arrive wins (Craig,
  31 Dec 2026, on #4898: "Wanderers", the league whose invite was sent again). `S13.25`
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
- So is unticking the gameweek scoring starts in when no ticked gameweek comes after it: the
  commissioner is told to move the start first (Craig, 30 Dec 2026, on #4120). `S13.22`
- An unticked gameweek is just skipped: it scores nothing and has no head-to-head. Line-ups,
  waivers, free agency and trades run on their normal schedule: "i think we just ditch this break
  concept youve over complicated it" (Craig, 19 Nov 2026, on
  [#2663](https://github.com/cBallGitWork/draft-platform/issues/2663), over his "we lock
  everything" of 1 Nov 2026). `S13.16`
- Dropped with it, from the break weeks grill (Craig, 18 Nov 2026): a break locking a league's
  claims, waivers, free agency and trades. `S13.5 withdrawn`
- Dropped: the commissioner's switch for that lock. `S13.6 withdrawn`
- Dropped: when a break locks and reopens. `S13.7 withdrawn`
- Dropped: claims waiting for the reopening run. `S13.8 withdrawn`
- Dropped: the break's Mail letter and Home's "Break · reopens Wed". `S13.9 withdrawn`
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
