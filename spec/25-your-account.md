# 25. Your account

Feature 25 of [SPEC.md](../SPEC.md). Only Craig's answers: `/grill` on Your account, two rounds
(8 Dec 2026), and a third on display names (9 Dec 2026). Each answer was "yes" to Claude's recommendation unless it quotes Craig.

## The page

- An Account page, reached from the top bar beside Sign out (Craig, 8 Dec 2026). `S25.1`

## Display name

- One display name across all his leagues, never one per league (Craig, 8 Dec 2026). Letters name
  people by it (`spec/16`). `S25.2`
- A display name is 1 to 30 characters, an emoji counting as one, and differs from everyone else's
  in each of his leagues. One that clashes when he joins gets a number added: "craig2" (Craig,
  8 Dec 2026). `S25.3`
- His display name shows under his team's name wherever a team appears (the table, a matchup, the
  draft board, Mail), small and muted (Craig, 9 Dec 2026). `S25.12`
- He changes it on the Account page at any time, under the same rules as `S25.3`, and the new name
  shows everywhere, old letters included (Craig, 9 Dec 2026). `S25.13`
- A change to a name another manager in one of his leagues already has is refused, and no number
  is added: "Someone in your league is already called Craig" (Craig, 10 Dec 2026). `S25.16`
- A freed name can be taken again; a "craig2" stays "craig2" until he changes it himself (Craig,
  9 Dec 2026). `S25.14`
- The display name is stored: the part of his email before the @ fills it when he joins (`S16.11`),
  and from then on it is his to change (Craig, 9 Dec 2026). `S25.15`

## Emails

- A switch each for "on the clock" and waiver results, both on to start. Every other email
  (`spec/11`) is always sent (Craig, 8 Dec 2026). `S25.4`
- He can change his email address, built now: "we should probably do that" (Craig, 8 Dec 2026,
  to Claude's "later?"). `S25.5`
- He types the new address and a link is emailed to it; nothing changes until he opens it, and the
  old address gets a note that it changed (Craig, 8 Dec 2026). `S25.6`
- While the beta lets only listed emails sign in (`spec/13`), a confirmed change puts the new
  address on the list in place of the old one (Craig, 8 Dec 2026). `S25.7`

## Deleting the account

- Deleting is on the Account page, with two "are you sure"s: "another are you sure" (Craig,
  8 Dec 2026, to Claude's one), then gone at once. `S25.8`
- It works as leaving each of his leagues: his team stays, and the auto team runs it until a new
  manager takes over (`spec/13` Leaving, `S13.3`; Craig, 8 Dec 2026). `S25.9`
- It is refused while he is a league's commissioner, naming the leagues, and telling him to hand
  the role on first (Craig, 8 Dec 2026). A co-commissioner, or the manager running a league until a
  commissioner is named, is refused the same way, and told to step down from the role first (Craig,
  10 Dec 2026, on #3040). `S25.10`
- His email is erased, and letters that named him show "Caretaker" in his place: "Caretaker"
  (Craig, 8 Dec 2026, to Claude's "a former manager"). `S25.11`
