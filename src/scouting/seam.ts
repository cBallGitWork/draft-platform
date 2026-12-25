// The seam for Scouting's players list (#373): what the screen reads. Convex fills it in live
// (liveScouting.ts); the preview and the tests hand the screen their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { ClubsAhead } from "../../convex/scouting/besideList";
import type { Comparison } from "../../convex/scouting/compare";
import type { Per90Panel } from "../../convex/scouting/per90Figures";
import type { Period } from "../../convex/scouting/periods";
import type { PlayersFilters, PlayersList, PlayersSort } from "../../convex/scouting/playersList";
import type { StatRace } from "../../convex/scouting/statRace";
import type { YourPlayer } from "../../convex/scouting/yourPlayer";
import type { HisFlag } from "../shared/words";
import type { ClaimsSeam } from "../myTeam/claims/seam";
import type { PlayerCardSeam } from "../playerCard/seam";
import type { ScoutsSeam } from "./scouts/seam";
import type { QueueFromShortlist, ShortlistSeam } from "./shortlist/seam";

export type { Comparison, Period, PlayersFilters, PlayersList, PlayersSort, StatRace, YourPlayer };
export type { RacingTeam } from "../../convex/scouting/statRace";
export type { ComparedPlayer } from "../../convex/scouting/compare";
export type { HeldByFilter, ListedPlayer, SortColumn } from "../../convex/scouting/playersList";

/** The player card's pickup, claim and drop, which the selected player's panel offers too. */
export type WaiverActionSeam = Pick<PlayerCardSeam, "useCardAction" | "useWaiverChanges">;

/** What the list shows beside its players' own rows: each club's next matches by its code, undefined
 *  while they load; the flag of every man out or doubtful, by his code, none while they load; and
 *  the season with its newest gameweek, undefined while it loads and null with none held. */
export type BesideList = {
  nextFixtures: ReadonlyMap<number, ClubsAhead["clubs"][number]["nextFixtures"]> | undefined;
  flags: ReadonlyMap<number, HisFlag>;
  season: ClubsAhead["season"] | undefined;
};

/** The players list, and beside it the selected player's panel, which picks him up or claims him
 *  and says where the manager's pending claim on him stands, the league's bid order, which the
 *  Released line names, the manager's shortlist, which feeds his draft queue, and his team's
 *  scouts. */
export type ScoutingSeam = ShortlistSeam & QueueFromShortlist & ScoutsSeam & WaiverActionSeam & Pick<ClaimsSeam, "usePendingClaims" | "useWaivers"> & {
  /** The two players with these codes side by side, each with his minutes and per-90 figures over
   *  the list's period for the first's area and the list's stat (or null), live (a hook): undefined
   *  while it loads, and with null for the codes, as nothing is asked. */
  useComparison(leagueId: Id<"leagues">, codes: readonly number[] | null, stat: string | null, period: Period): Comparison | undefined;
  /** The manager's own player at the main position of the player with this code, to compare him
   *  with, and whether the squad is full, as of `now` (a minute's), live (a hook): undefined while
   *  it loads, null for someone running no team. */
  useYourPlayer(leagueId: Id<"leagues">, playerCode: number, now: number): YourPlayer | undefined;
  /** The selected player's per-90 figures and percentiles over the list's period, the list's stat
   *  (or null) among them, live (a hook): undefined while they load. */
  usePer90(leagueId: Id<"leagues">, playerCode: number, stat: string | null, period: Period): Per90Panel | undefined;
  /** Keeps what `usePer90` ranks a player among open while `open` (a hook): called above his panel,
   *  which is drawn afresh for each player, so the next one selected isn't sent it all again. */
  useKeepPer90(leagueId: Id<"leagues">, stat: string | null, period: Period, open: boolean): void;
  /** The players the filters keep, in the sort's order, each with his figures over `period` (the
   *  season when left out, as the draft room asks) and his total there of the shown stat (a
   *  catalogue key, an own stat's of the site's set, or null for none), every club for the club
   *  filter and the site set's own stats for the stat box, and with a `keep` code that player's
   *  row whatever the filters keep (`kept`), live (a hook): undefined while they load. */
  usePlayersList(leagueId: Id<"leagues">, filters: PlayersFilters, sort: PlayersSort, stat: string | null, period?: Period, keep?: number): PlayersList | undefined;
  /** What stands beside the list's rows at `now` (a minute's), live (a hook). It never takes the
   *  list's filters, sort or page. */
  useBesideList(leagueId: Id<"leagues">, now: number): BesideList;
  /** The stat race (#800): every team's season totals, most of `stat` (a catalogue key) first, the
   *  scoring categories and where a mid-season league's totals start, live (a hook): undefined
   *  while it loads. */
  useStatRace(leagueId: Id<"leagues">, stat: string): StatRace | undefined;
};
