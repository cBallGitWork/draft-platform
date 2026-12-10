import type { LastGameweek } from "./seam";
import { MatchLines } from "../shared/match/Breakdown";
import { Loading, PanelNote } from "../ui/Panel";
import { gameweekShort } from "../shared/when/words";
import { LAST_GAMEWEEK_HEAD, lastGameweekLoadingWords, lastGameweekUnscoredWords, noMatchBreakdownWords, notInLineupWords } from "./words";

/** A player panel's Last GW block, on Tactics and Squad alike (spec/12 S12.44; the approved
 *  pictures, 1440-selected.png): a bar with the gameweek, then each of his matches as the matchup's
 *  breakdown has it, its rule under each line and his role's line last. Nothing before any gameweek
 *  has begun. */
export function LastGameweekBlock({ lastGameweek }: { lastGameweek: LastGameweek | undefined }) {
  if (lastGameweek?.kind === "notBegun") return null;
  return (
    <section aria-label={LAST_GAMEWEEK_HEAD}>
      <h3 className="flex justify-between bg-head px-3 font-semibold text-ground">
        <span>{LAST_GAMEWEEK_HEAD}</span>
        {lastGameweek !== undefined && <span>{gameweekShort(lastGameweek.gameweek)}</span>}
      </h3>
      <Lines lastGameweek={lastGameweek} />
    </section>
  );
}

function Lines({ lastGameweek }: { lastGameweek: Exclude<LastGameweek, { kind: "notBegun" }> | undefined }) {
  if (lastGameweek === undefined) return <Loading className="px-3 py-2">{lastGameweekLoadingWords}</Loading>;
  switch (lastGameweek.kind) {
    case "notInLineup":
      return <PanelNote>{notInLineupWords(lastGameweek.gameweek)}</PanelNote>;
    case "unscored":
      return <PanelNote>{lastGameweekUnscoredWords(lastGameweek.reason)}</PanelNote>;
    case "scored":
      return lastGameweek.breakdown.length === 0 ? (
        <PanelNote>{noMatchBreakdownWords}</PanelNote>
      ) : (
        lastGameweek.breakdown.map((match) => <MatchLines key={match.fixtureCode} match={match} version={lastGameweek.version} />)
      );
  }
}
