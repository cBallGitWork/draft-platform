import { matchupColours, sidePaintOf, teamPaintOf, type TeamColour } from "../../convex/shared/teamColours";
import { nextByDeadlines } from "../../convex/gameweeks/nextGameweek";
import type { LeagueTable } from "../table/seam";
import { useMinute } from "../shared/useMinute";
import { Panel, TEXT_INKS, TeamStripe } from "../ui/Panel";
import { againstWords, countdownWords, placeWords, pointsShort } from "./header/words";
import { gamesIn, standingOf } from "./header/teamStanding";
import type { TeamSettings } from "./seam";
import { PREVIEW_TITLE } from "./words";

/** How the team will look in the name and colours being edited, before Save (S12.32; the approved
 *  1440-settings.png): its header, then its matchup against its next opponent. `saved` is the name
 *  the league's table still knows it by. */
export function SettingsPreview({
  name,
  saved,
  colours,
  others,
  table,
}: {
  name: string;
  saved: string;
  colours: readonly TeamColour[];
  others: TeamSettings["others"];
  table: LeagueTable | undefined;
}) {
  const now = useMinute();
  const paint = teamPaintOf(colours);
  const standing = table === undefined ? null : standingOf(table, saved);
  const next = table && nextByDeadlines(table.gameweeks, ({ deadline }) => deadline, now);
  const against = table && next && gamesIn(table, saved, next.gameweek)[0]?.against;
  return (
    <Panel title={PREVIEW_TITLE}>
      <div className="flex flex-col gap-4 p-3">
        <div>
          <div
            className={`flex min-h-tap flex-wrap items-center justify-between gap-x-4 px-3 py-2 shadow-bevel-plate ${paint === undefined ? "bg-plate" : TEXT_INKS[paint.ink]}`}
            style={paint && { backgroundColor: paint.header }}
            data-one-ink={paint?.oneInk || undefined}
          >
            <p className="min-w-0 text-heading wrap-anywhere display-face">{name}</p>
            <p className="flex gap-4">
              {standing !== null && (
                <span>
                  {placeWords(standing.place)}, <span className="font-bold text-figure one-ink:text-inherit">{pointsShort(standing.points)}</span>
                </span>
              )}
              {next?.deadline != null && <span className="text-derived one-ink:text-inherit">{countdownWords(next.deadline - now)}</span>}
            </p>
          </div>
          {paint !== undefined && <TeamStripe colours={paint.stripe} />}
        </div>
        {against && <MatchupBar name={name} colours={colours} opponent={againstWords(against)} theirs={others.find((other) => against.kind === "team" && other.name === against.team)?.colours} />}
      </div>
    </Panel>
  );
}

/** The matchup's two names, each on its half's colour (S12.27). */
function MatchupBar({ name, colours, opponent, theirs }: { name: string; colours: readonly TeamColour[]; opponent: string; theirs: readonly TeamColour[] | undefined }) {
  const paints = matchupColours(colours, theirs).map(sidePaintOf);
  return (
    <p className="grid grid-cols-2 font-bold">
      {[name, opponent].map((side, index) => {
        const paint = paints[index];
        return (
          <span
            key={index}
            className={`flex min-h-10 min-w-0 items-center px-3 wrap-anywhere ${index === 0 ? "" : "justify-end text-right"} ${paint === undefined ? "bg-plate" : TEXT_INKS[paint.ink]}`}
            style={paint && { backgroundColor: paint.colour }}
          >
            {side}
          </span>
        );
      })}
    </p>
  );
}
