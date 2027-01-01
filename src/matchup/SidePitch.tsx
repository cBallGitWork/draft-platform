import { LINE_OF_AREA, cellKey, LANES, sameCell } from "../../convex/lineup/pitch";
import type { MatchupBenchSlot, MatchupSide, MatchupStarter } from "../../convex/matchup/matchupShape";
import type { Line } from "../../convex/shared/lineNames";
import { LINE_PLACE, LineList, LinePitch } from "../ui/pitch/LinePitch";
import { plateNamesOf } from "../ui/pitch/plateNames";
import { PITCH_ROOM_STYLE } from "../ui/pitch/pitchMarkings";
import { PitchLines } from "../ui/pitch/PitchLines";
import { RoleRuns } from "../ui/pitch/RoleRuns";
import { cellGridOf, ROWS_DRAWN, rowLayoutOf } from "../ui/pitch/rowLayout";
import { PlayerTile, type Picking, type TileMan } from "./PlayerTile";
import { benchLabel, BENCH_TITLE, sidePitchLabel } from "./words";

// A side's pitch on the matchup (spec/10, The matchup, as a live match: "each starter shows his
// slot's position label and his role's run, as on the Tactics pitch"; #850), as the approved
// picture draws it: the Tactics pitch's grass, rows and runs, each man's tile at his slot. A sub
// who came on stands in the slot he came on in, with its label and his own role's run, and the man
// he replaced leaves the pitch for the bench (Craig, 6 Nov 2026). Under it the bench, a row of
// tiles in bench order.

export type TeamSide = Extract<MatchupSide, { kind: "team" }>;
/** A man on the pitch: a starter, or a bench player once he has come on. */
export type OnPitch = MatchupStarter | CameOn;
type CameOn = MatchupBenchSlot & Pick<MatchupStarter, "place">;

/** Who stands on the pitch: every starter but one subbed off (one no one could replace keeps his
 *  slot, scoring nothing), and every bench player who came on, in his slot. */
export function onPitch({ lineup: { starters, bench } }: TeamSide): OnPitch[] {
  const cameOn = bench.filter((slot): slot is CameOn => slot.place !== null);
  return [...starters.filter((starter) => starter.autoSub?.kind !== "off"), ...cameOn];
}

/** The bench row, in bench order: each bench player not on, and in a sub's place the starter he
 *  came on for, "Off" (the approved picture); no one, where that starter has left the squad. */
export function offPitch({ lineup: { starters, bench } }: TeamSide): TileMan[] {
  return bench.flatMap((slot): TileMan[] => {
    if (slot.autoSub?.kind !== "on") return [slot];
    const { playerCode } = slot.autoSub;
    return starters.filter((starter) => starter.playerCode === playerCode && starter.autoSub?.kind === "off");
  });
}

/** A man as the runs read him: his cell and his role, none out of position. */
const asStarter = ({ playerCode, area, place, role }: OnPitch) => ({ playerCode, area, lane: place.lane, role: role?.key ?? null });

/** `picking` is whose breakdown is open, marked here, his run the phone's; `runsShown` is the
 *  side's switch. A `classic` league's men stand in their positions' five rows, as on its Tactics pitch. */
export function SidePitch({ side, classic, picking, runsShown }: { side: TeamSide; classic: boolean; picking: Picking; runsShown: boolean }) {
  const players = onPitch(side);
  const bench = offPitch(side);
  // Each man's name as the Tactics pitch's plates have it, his surname, or the whole name he goes by (S04.64), never cut.
  const names = plateNamesOf([...players, ...bench]);
  const starters = players.map(asStarter);
  const rows = rowLayoutOf(starters);
  const rowTiles = (line: Line) =>
    players
      .map((man, at) => ({ man, plateName: names[at]! }))
      .filter(({ man }) => (man.line ?? LINE_OF_AREA[man.area]) === line)
      .toSorted((one, other) => LANES.indexOf(one.man.place.lane) - LANES.indexOf(other.man.place.lane))
      .map(({ man, plateName }) => <PlayerTile key={man.playerCode} man={man} plateName={plateName} picking={picking} strip className={LINE_PLACE} />);
  return (
    <>
      <div style={PITCH_ROOM_STYLE} className="pitch-room-full p-2">
        {classic ? (
          <LinePitch label={sidePitchLabel(side.teamName)} className="pitch mx-auto" row={(line) => <LineList>{rowTiles(line)}</LineList>} />
        ) : (
          <div className="pitch relative mx-auto">
            <PitchLines rows={rows} />
            <RoleRuns starters={starters} runs={side.runs} rows={rows} tapped={picking.picked} switchedOn={runsShown} />
            <ul aria-label={sidePitchLabel(side.teamName)} style={cellGridOf(rows)} className="absolute inset-0 grid">
              {ROWS_DRAWN.flatMap((area) =>
                LANES.map((lane) => {
                  const cell = { area, lane };
                  const at = starters.findIndex((starter) => sameCell(starter, cell));
                  if (at === -1) return <li key={cellKey(cell)} aria-hidden="true" />;
                  return <PlayerTile key={cellKey(cell)} man={players[at]} plateName={names[at]!} picking={picking} strip className="items-center justify-center p-0.5" />;
                }),
              )}
            </ul>
          </div>
        )}
      </div>
      <div className="mx-2 flex items-start gap-2 border-t border-panel-edge px-1 py-1">
        <h3 className="shrink-0 py-2 pr-1 font-semibold text-soft">{BENCH_TITLE}</h3>
        <ul aria-label={benchLabel(side.teamName)} className="flex min-w-0 grow flex-wrap gap-1">
          {bench.map((man, index) => (
            <PlayerTile key={man.playerCode} man={man} plateName={names[players.length + index]!} picking={picking} strip={false} className="max-w-tile min-w-tile-least flex-1" />
          ))}
        </ul>
      </div>
    </>
  );
}
