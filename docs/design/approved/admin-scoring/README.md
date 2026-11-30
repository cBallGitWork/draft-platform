# Admin dashboard: Scoring

Route: `/admin`, its Scoring tab, between Dubious goals and Feeds (`S14.35`). Only the site admin
sees it. Managers read the set on the Table page's Scoring tab (`approved/table/1440-scoring.png`),
which stays read-only. Today's editor at `/leagues/$leagueId/scoring` (`src/scoring/ScoringPage.tsx`)
moves here (#2270, part of #1034).

## The pictures

- `1440.png`: Live. Clean sheet open, WB being fixed from 1 to 2, "Save fix" with what it changes
  and from when; This set, Versions, and the coming patch 26_27.3 picked, with Withdraw.
- `1440-draft.png`: Draft patch. Saves changed to 1 per 2 and Tackles won new; Announce with the
  changes from live and the gameweek it takes effect; the rule balance lab's report on the draft.
- `1440-own-stat.png`: making a stat of your own on the Draft patch, its short code refused for
  matching Tackles won's.

## Approved

30 Nov 2026: Craig, "Approve them". With it:
- "Admin tab": the rules editor is the admin dashboard's Scoring tab (`S14.35`).
- "Mail + patch notes": a fix is told by a Mail letter and the patch notes, no banner (`S14.33`).
- "Patch only": a category is removed only by a patch (`S14.34`).

The four reviewers' fixes, before Craig saw it: Live edits values only, the way a rule scores and
adding or removing a category change by patch; Versions on both tabs, its Withdraw and notes in the
picked version's panel, never a column; Changed, New and Coming as square chips; the changes from
live beside Announce; pricing as one choice (Everyone, By area, By position); 28px rows; the lab's
slot before its role and its averages cyan; past starters with no position as their own table; the
draft's samples kept apart from the coming patch's.

## The Football Manager idea

FM's inbox: the list on the left, the picked item in the middle, titled widgets down the right.

## Interaction notes

- **Live, Draft patch:** the two tabs. Live edits the values in force, saved as a fix; Draft patch
  edits everything, saved as a draft.
- **A category row:** opens it in the middle. Changed and New mark the draft's differences.
- **Add, Make a stat of your own:** Draft patch only; Add lists stats not in the set yet.
- **Per action, Per number, Bands / Everyone, By area, By position:** the rule's kind and pricing.
- **Points limit, Earned only after a number of minutes:** tick boxes that open their columns.
- **Save fix:** the bar says what it changes and from which gameweek; Discard puts it back.
- **Save draft:** greyed with nothing to save. The tab says when the draft was saved.
- **Announce:** from the gameweek picked, at least 7 days off; the lab runs again on it (`S14.12`).
- **Run the lab:** on the saved draft. A draft saved after the run marks the report out of date.
- **A version row:** opens it in the panel below; a coming patch has Withdraw (a confirm).
- **Whole points only:** a draft refuses a fraction with the reason while it is on.
- **Make it:** a name or short code matching a catalogue stat's is refused, saying whose it is.
- **Two people saving:** the second save is refused, naming who saved and when, with their edits
  kept on screen (spec/14, The rules editor).

## Placeholders

- None. Names, values, versions and the lab's figures are samples.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, boards `Admin-Scoring`, `Admin-Scoring-Draft`,
`Admin-Scoring-OwnStat`.
