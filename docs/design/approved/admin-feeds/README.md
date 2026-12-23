# Admin dashboard: Feeds

Route: `/admin`, its Feeds tab, carrying a count of the feeds late or failing. Only the site admin
sees it. Built as `src/admin/feedsTab/FeedsTab.tsx` (#35); this picture binds its layout (#2272, part
of #1034).

## The pictures

- `1440.png`: Sun 30 Nov, GW14 live. The feeds, needing you first: Live matches for the Premier
  League failing on a score problem, picked on the right with its last error and its match; the
  Scottish Premiership's live matches late. Corrections after the lock under the feeds; Scoring
  behind and Leagues skipped on the right.

## Approved

30 Nov 2026: Craig, "Approve it". With it, written into spec/15:
- "Late, limits I set": a feed past its expected gap is Late and emails the admin; the admin sets
  each gap on Settings (`S15.10`). The Settings picture has no row for it yet: the build adds one
  per feed to its Site settings panel.
- "7 days": a correction after the lock stays listed for 7 days (`S15.11`).
- "No, view only": no button to run a feed (`S15.12`).

The four reviewers' fixes, before Craig saw it: one Last arrived column, not two; the picked row
marked with the cyan bar, the state alone in orange; Corrections and Scoring behind as 28px tables,
Scoring behind naming whose stats are missing; a Leagues skipped widget, showing None; counts on
every plate and on the tab; the sentences explaining each widget cut.

## The Football Manager idea

FM's inbox: the list on the left, needing you first, the picked item on the right, widgets under it.

## Interaction notes

- **Feeds tab count:** the feeds late or failing (orange).
- **A feed row:** opens it on the right. Late and Failing in orange; the list puts them first.
- **The picked feed:** its state and since when, when it last arrived, when it last emailed you
  (once a day at most, `S15.6`), and its last error. A score problem names its match, which opens
  the match page (`S15.5`).
- **Scoring behind:** each match still provisional past the correction window, whose stats are
  missing, and its full time.
- **Corrections after the lock:** each stat a feed changed after the match locked, for 7 days.
- **Leagues skipped:** each league whose broken rules made the football feed skip it, and when; None
  when there are none.

## Placeholders

- None. Feeds, times, matches and players are samples.

## Canvas

<https://claude.ai/artifact/HjawmrL2GPJ3bJzT1m3Cap>, board `Admin-Feeds`.
