# My team: Squad

Route: `/team/squad`, the Squad tab, checked on `/team/squad?preview=manager`.

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: the table's panel has no title of its own: Stats, Schedule and Rules head it. My team's title bar holds the tabs,
the scoring notice, the deadline and the opponent (`S12.85`).

## The pictures

- `1440.png`: the Squad tab at rest on its Stats view, with Your XI and Mail and news down the
  right (Squad A7). The pictures say "Your eleven"; on screen it is "Your XI" (SPEC.md Glossary,
  Craig, 18 Nov 2026, #3329).
- `1440-selected.png`: Saka tapped, his season panel open on top of the right column, Your XI
  under it, and Mail and news moved under the table (Squad A7, selected). Redrawn 10 Dec 2026 with
  the Last GW block in place of "Role last GW": spliced into the approved picture, which has no
  source file, so the left column's foot is blank ground.

Not drawn: until the league's draft is done Your XI, Set his role and the Best role row are left
out, as Tactics is shut (`spec/05` S05.106; Craig, 1 Jan 2027).

## Approved

1 Nov 2026: approved with Tactics A8. Craig's "yes a8 looking better" answered "Are Tactics A8 and
Squad A7 approved too?".

Last GW, 10 Dec 2026: Craig, "Approve" (#3180, for #2445; `spec/12` S12.44). The block is the one
in Tactics' player panel (`docs/design/approved/team/`, Last GW): the match and his total, a line
per category with its rule under it, his role's line last.

Drop and Replace him, 28 Dec 2026: Craig, "Yes, build and ship", to a picture of the panel's foot:
Set his role, Drop and Replace him in one row, Player card at the right of the line under them.

## Two marks, 28 Dec 2026

The table draws one mark a man: the yellow card, one booking from a ban, is Caicedo's (`spec/05`
S05.60). Your XI shows the yellow card too, as it shows every mark (`spec/05` S05.58). A man with
two marks wears both, the other mark first and the yellow card after it, as S05.60 orders them
(the red cross, then the yellow card). In the table's rows the second sits beside the first; in
Your XI it sits below the first at the shirt's corner. No picture draws a man with two; this is
Claude's call on a small look detail under Craig's standing answers (#4024), not a new approval.

## The Football Manager idea

FM's Squad › First Team: the whole squad in one table, with a picker for the table's view. With it,
Fantrax's roster, which keeps the lineup's pitch in the sidebar. Their organisation, never their
colours.

## Interaction notes

- The view picker, Stats | Schedule | Rules: changes the table's view. Stats is drawn; Schedule's and
  Rules' columns are not, and are built to Craig's answers on #1006 (6 Nov 2026): Schedule heads the
  next 6 gameweeks, a blank week's cell empty and a double's holding both matches; Rules has one row
  per limit, naming the players it counts, a row outside it flagged with how far out.
- A row: opens his season panel on top of the right column. The cross closes it.
- Squad number ▾, in his panel: changes his squad number (`spec/05`, Squad numbers).
- Set his role, in his panel: opens Tactics with him selected (see Answered).
- Drop, in his panel: asks "Drop Saka?" with Drop and Keep him, then he goes (`spec/08` S08.45).
- Replace him, in his panel: opens Scouting on his position, with him named as the man who goes.
- Player card, in his panel: opens his player card.
- After a name, a position he could lose is orange words, "ST?", and one he stands out of position
  at is an orange chip (`S06.27`; Craig, 1 Jan 2027).
- Your XI: the lineup's pitch and bench, each with his season points. Set lineup opens the
  Tactics tab.
- Mail and news: a letter opens it in Mail; All mail opens Mail.

## Placeholders

Each shows in its place and size until its data comes.

| Placeholder | Waits for | Where it's tracked |
|---|---|---|
| Next 3's colours | where fixture difficulty comes from | to-grill: Where fixture difficulty comes from |
| The status chips after a name, and the panel's Doubt line | settled: the chips from Sportmonks' statuses, and the booking chip | `spec/05` S05.59-S05.60 |
| The panel's Best role, with no lineup open to set (the season over) | its stars come with the lineup being set; built otherwise (#11) | #11 |
| The panel's Started and Role points (empty boxes) | their build: what each counts is answered below | answered 1 Nov 2026 |

## Answered

The README's open questions, answered by Craig's "ok" to Claude's suggestions (1 Nov 2026):

- **Started**: games he started for your team.
- **Role points**: the points his roles added or took away this season.
- **Set his role**: opens Tactics with him selected.
- **Schedule**: his next 6 fixtures.
- **Rules**: your squad against the league's limits.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>
