import type { LeaguePosition } from "../../convex/positions/positionTables";
import type { WaiverOrderType } from "../../convex/rules/leagueRulesShape";
import type { CatalogueStat } from "../../convex/scoring/statCatalogueList";
import { BesideLabel } from "../ui/BesideLabel";
import { PANEL_BODY } from "../ui/Panel";
import { Choice } from "../ui/Choice";
import { StatBox } from "../ui/StatBox";
import { positionsPlayed } from "../shared/words";
import { PERIODS } from "../../convex/scouting/periods";
import type { HeldByFilter, Period, PlayersFilters, PlayersList } from "./seam";
import {
  availabilityLabel,
  availabilityWords,
  clubLabel,
  countWords,
  everyClubWords,
  everyPositionWords,
  nameLabel,
  namePlaceholder,
  noStatWords,
  periodLabel,
  periodWords,
  positionLabel,
  releasedExplained,
  statLabel,
} from "./words";

const NAME_ID = "players-name";
const POSITION_ID = "players-position";
const CLUB_ID = "players-club";
const STAT_ID = "players-stat";
const PERIOD_ID = "players-period";
/** A select's value for "every one": no position or club code is empty. */
const EVERY = "";

const HELD_BY_FILTERS: readonly HeldByFilter[] = ["all", "freeAgents", "onWaivers", "owned"];

/** The players list's filters, as the approved picture lays them out: who holds him, how many the
 *  view keeps and the name box on the first row; his position, his club, the stat shown and the
 *  period the figures are over on the second. */
export function Filters({
  filters,
  classic,
  clubs,
  filterBy,
  ownStats,
  scored,
  stat,
  show,
  name,
  find,
  count,
  period,
  choosePeriod,
  bidOrder,
}: {
  filters: PlayersFilters;
  /** Whether the league is a classic one, whose players each play one of five positions. */
  classic: boolean;
  clubs: PlayersList["clubs"] | undefined;
  filterBy: (change: Partial<PlayersFilters>) => void;
  ownStats: PlayersList["ownStats"] | undefined;
  scored: PlayersList["scored"] | undefined;
  stat: CatalogueStat | null;
  show: (chosen: CatalogueStat | null) => void;
  /** What the name box holds, and a change to it. */
  name: string;
  find: (name: string) => void;
  /** How many players the list keeps, or undefined while it loads. */
  count: number | undefined;
  /** What the figures are over, and a change to it. */
  period: Period;
  choosePeriod: (period: Period) => void;
  /** The league's bid order, which the Released line names, or undefined while it loads. */
  bidOrder: WaiverOrderType | undefined;
}) {
  return (
    <div className={`${PANEL_BODY} desk-controls-filter`}>
      <div className="flex flex-wrap items-center gap-3">
        <Choice
          label={availabilityLabel}
          name="players-availability"
          options={HELD_BY_FILTERS}
          words={availabilityWords}
          chosen={filters.availability}
          onChoose={(availability) => filterBy({ availability })}
          labelShown={false}
        />
        {count !== undefined && <span className="text-soft">{countWords(count)}</span>}
        <BesideLabel id={NAME_ID} label={nameLabel} className="ml-auto">
          <input id={NAME_ID} type="search" value={name} placeholder={namePlaceholder} onChange={(event) => find(event.target.value)} className="text-box w-full lg:w-44" />
        </BesideLabel>
      </div>
      {filters.availability === "onWaivers" && <p className="text-muted">{releasedExplained(bidOrder)}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        <BesideLabel id={POSITION_ID} label={positionLabel}>
          <select
            id={POSITION_ID}
            value={filters.position ?? EVERY}
            onChange={(event) => filterBy({ position: event.target.value === EVERY ? null : (event.target.value as LeaguePosition) })}
            className="text-box"
          >
            <option value={EVERY}>{everyPositionWords}</option>
            {positionsPlayed(classic).map(({ position, name: positionName }) => (
              <option key={position} value={position}>
                {positionName}
              </option>
            ))}
          </select>
        </BesideLabel>
        <BesideLabel id={CLUB_ID} label={clubLabel}>
          <select
            id={CLUB_ID}
            value={filters.clubCode ?? EVERY}
            onChange={(event) => filterBy({ clubCode: event.target.value === EVERY ? null : Number(event.target.value) })}
            className="text-box"
          >
            <option value={EVERY}>{everyClubWords}</option>
            {(clubs ?? []).map((club) => (
              <option key={club.code} value={club.code}>
                {club.name}
              </option>
            ))}
          </select>
        </BesideLabel>
        <StatBox id={STAT_ID} label={statLabel} noneWords={noStatWords} ownStats={ownStats} scored={scored} stat={stat} show={show} />
        <BesideLabel id={PERIOD_ID} label={periodLabel}>
          <select id={PERIOD_ID} value={period} onChange={(event) => choosePeriod(event.target.value as Period)} className="text-box">
            {PERIODS.map((each) => (
              <option key={each} value={each}>
                {periodWords[each]}
              </option>
            ))}
          </select>
        </BesideLabel>
      </div>
    </div>
  );
}
