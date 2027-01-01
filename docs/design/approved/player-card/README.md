# The player card

**Contents:** [The picture](#the-picture) · [Approved](#approved) · [The Football Manager idea](#the-football-manager-idea) ·
[Interaction notes](#interaction-notes) · [Placeholders](#placeholders) · [The four calls](#the-four-calls) · [Canvas](#canvas)

Route: `/leagues/$leagueId/players/$playerCode`, checked on
`/leagues/preview-pro-league/players/1?preview=manager`.

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: the scoring notice is a tag in the header, and what a scout does shows once you press the button.

1 Jan 2027: naming a man in a trade under review as the one to go puts one orange line by the Bid button,
saying what has to happen for the bid to work (Craig: "Yes, build all twelve fixes and merge them"); spec/08 `S08.57`.

1 Jan 2027: three changes over the picture (Craig: "Yes, build all six"). The game log's points are headed
"Stat points", the Glossary's words on screen for the picture's "Base points", as they leave out his role and
his team's instructions (spec/12 `S12.110`). His season is added up in a last row under the game log (`S12.111`).
Signing him asks first where a man goes for him, and then says he is yours and who you dropped (spec/08
`S08.59`, `S08.60`).

## The picture

- `1440.png`: Cole Palmer's card as a manager sees it: another team's player whom he has scouted, with
  GW8 selected so its breakdown shows on the right, and GW6 postponed. Board "idea A" on the canvas.

The picture still says "Role fit": it now reads "Suits" on every screen (Craig, 10 Dec 2026, on #3154).

## Approved

7 Nov 2026: Craig, "approved for now but will need to scale for other leagues". Before it, his
changes: "This should just show stats like Fantrax/FPL does with base score/mins etc", "Would be nice
to get a player portrait too for some colour" and "Teams next fixtures could probably be in a single
row". His "looks good" took Claude's recommendations on the four calls below.

Scaling to other leagues is still to work out: the card names a Premier League club, its fixtures and
FPL's news, and another league's would read its own competition's.

Then, 7 Nov 2026, after research into other fantasy sites (FPL, Fantrax, ESPN, Yahoo, Sleeper) and two
drawn ideas: "Your call on design, il approve, its a good base". Claude chose idea A: figures beside
the name, a postponed week kept as a row, and a Scoring | All stats switch on the game log. The game
log's columns follow the position switch, with common sense ("so strikers don't see CS").

10 Dec 2026: Craig, "Approve", of the shirt portrait (#3051, #3058): his club's shirt, 56px, with
his club number, where the empty photo box was. The small shirt beside his club's name went, as it
said the same thing. Later the same day Craig chose Sportmonks' photos ("Use them now"): a photo
takes the shirt's spot at the same size, and the shirt stays for a player with none.
The spot stays on the card whatever fills it, photo, shirt or our own art later: "Either way we show
a picture", "So keep the space" (Craig, 10 Dec 2026).

## The Football Manager idea

FM's player profile: the player across the top with his actions, his roles and their stars down the
left, the detail in the middle and titled widgets down the right. With it, FPL's and Fantrax's game
log: one row a match, his minutes and each scoring stat, then his points. Their organisation, never
their colours.

## Interaction notes

- A match's points no longer end with "Scored under the site's scoring" while there is no version to name (Craig, 30 Dec
  2026; spec/14 `S14.45`). The picture was drawn before that.
- Back: returns to the page the card was opened from.
- His owner's name: opens that team.
- Add to shortlist, Send a scout, Offer a trade: the actions for another team's player he has
  scouted. A free agent's card offers Claim or Pick up in place of Offer a trade, and your own player's
  offers Drop (`spec/08`, `spec/12`). Send a scout shows how many of the team's three are free.
- The position keys (CAM, W): price every match at that position, back to front, opening on the first.
  A player with one position has none (`spec/12`).
- Scoring | All stats: the game log shows the categories that score at his position, or every stat
  we hold.
- A match row: selects it, and its breakdown shows at the top of the right column. The newest match is
  selected when the card opens.
- A short code in the table's head (G, A, CS…): its full name on hover (`spec/14`, On screen). The
  columns are the site's scoring categories, so a patch that adds one adds a column.
- "Live" after the points: the match is still being played, its points provisional. "Overridden, was
  7": hover for the reason.
- A news note's source: opens the article. The admin also sees Hide on each note (`spec/21`).
- Older report: opens the scout's earlier report on him (`spec/19`; #375).
- A fixture cell: its difficulty in its colour, the words for screen readers and on hover.

## Placeholders

Each shows in its place and size until its data comes.

| Placeholder | Waits for | Where it's tracked |
|---|---|---|
| The portrait | Sportmonks' photo of him in the shirt's 56px spot, the drawn shirt with his club number where there is none (Craig, 10 Dec 2026: "Use them now") | `spec/12` (S12.7, S12.45) |
| Captain and set pieces | the hints after the mini beta | `spec/17`, Both |
| Suits and the scout report | scouts: hidden for a player you haven't scouted | #375 |
| News notes | the news job | `spec/21` |
| The fixtures' colours | where fixture difficulty comes from | to-grill: Where fixture difficulty comes from |

The club captain hint and the news notes are hidden on the built card until they are built, with
no gap where they were; whether he is out or doubtful, and why, stays (spec/12 S12.64; Craig,
27 Dec 2026). The picture still draws both boxes: that difference is approved.

## The four calls

Drawn as Claude recommended; Craig's "looks good", 7 Nov 2026:

- **Suits**: every role for each of his positions, each with its position's chip.
- **His role's points**: only in the selected match's breakdown, as their own line, never a column.
- **Match order**: newest first.
- **No season total** on the card. Replaced, 1 Jan 2027 (Craig: "Yes, build all six"): his season is added
  up under the game log, in Scoring and in All stats.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, under "Player card".
