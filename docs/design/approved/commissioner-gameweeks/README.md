# Commissioner › Gameweeks

Route: none yet. The picture draws a Commissioner item's Gameweeks tab, settled by Craig on 16 Nov
2026 in the Run the league grill on #2267 (UI 9).

The old Gameweeks page at /leagues/$leagueId/gameweeks is gone (#3209).

1 Jan 2027: the bars above the page's rows now follow the "Fewer rows" drawing, <https://claude.ai/artifact/XHnTVDFdaBAkhrnxCh6yaB>, over the
older picture: the title bar no longer repeats the league's name, and holds the scoring notice.

1 Jan 2027: the Waivers panel is headed Bids and says "Bids settle", "Bids due" and "bids will settle",
the Glossary's words; the button is still Run waivers now (Craig: "Yes, build all twelve fixes and merge them").
The pictures keep the old words.

## The picture

- `1440.png`: mid-season, GW1-10 begun, scoring starting in GW11, GW15 and GW29 not used, and
  GW38's deadline not known yet. The Waivers panel is open: Tuesday after GW10, 4 claims due.
- `1440-confirm.png`: Run waivers now pressed, its confirm in place of the button.
- `1440-locked.png`: Saturday, GW11 under way: the button greyed with its line.

## Approved

17 Nov 2026: Craig, "Approve", for the picture as drawn. That settles the panel's two open calls
the way the picture draws them: a tick saves straight away, with no confirm, and the season shows in
two halves, GW1-19 and GW20-38.

10 Dec 2026: Craig, "Approve", for the Waivers panel (Run waivers now, #2865) in its three
states, with his calls in the same session: the button is the secondary action, so Continue stays
the one main button; Claims due counts only claims a run would decide now; the count links to the
league's Transactions, filtered to claims waiting; a press just before a scheduled run is allowed;
the confirm's yes is the plain action, as a run deletes nothing. The review panel (FM player,
fantasy manager, UX, PM) asked for the locked and confirm states drawn, one line under the button,
"Closed" as a state word and the lock line naming the gameweek under way; all are in.

## The Football Manager idea

FM's competition schedule: every round on one screen with its date, and a right-hand widget
summing up what the schedule leads to. Its organisation, never its colours.

## Interaction notes

As drawn; the top menu and its tabs are Craig's Run the league answer (16 Nov 2026, #2267).

- **Top menu:** a Commissioner item after Mail, shown only to the commissioner and co-commissioner;
  tabs Gameweeks, Invites, Squads, Settings on its title plate.
- **Plays:** a tick box per gameweek that hasn't begun; each tick saves on its own. A begun
  gameweek shows "Begun" in place of the box and can't change.
- **Row words:** next to the tick, "Scoring starts" (cyan, the row lit as on the Settings picture)
  and "Not used".
- **Deadline:** the league's own; "Not known yet" while the feed has no date.
- **The line under the table:** what a gameweek not used locks, and that a change redraws only
  head-to-heads not yet played (spec/13, Gameweeks).
- **Waivers panel:** Free agency (Closed, Open, Locked), Next run (the league's next run time;
  `—` with none ahead), Claims due (due claims only, with See them › to Transactions' claims
  waiting), and Run waivers now for the commissioner and co-commissioner. A press opens its
  confirm in place: "Run waivers now? 4 claims will be decided and managers told in Mail." with
  Run them and Cancel. It counts as the first run after a gameweek, so free agency opens. From the
  deadline to the gameweek's last match the button is greyed with "Waivers can't run from the
  deadline until GW11's last match." (spec/08 S08.31, Craig's answers on #2865).
- **This season widget:** Plays N of 38, the gameweeks not used, Scoring starts with Edit › to
  Settings › Fixtures, the next deadline and its countdown.
  The countdown's label reads "Countdown", not the picture's "Locks in": every screen says
  "deadline", never "locks" (SPEC.md, Glossary; Craig, 18 Nov 2026).

## Placeholders

- None: every fact here is held today. The dates and the countdown's "4d 1h" are samples,
  read as of 17 Nov 2026.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, board `Commissioner-Gameweeks`.
