import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { squadCodes } from "../squads/squadPlace";
import { lineupPlayersIn } from "../shared/lineupPlayers";
import { gameModeOf } from "../rules/gameMode";
import { classicFormationsOf } from "../rules/firstRules";
import { starsLookupIn } from "../stars/playerStars";
import { droppedStarter } from "../shared/bestRole";
import { stillKept } from "./lineup";
import { heldCell, sameCell } from "./pitch";
import { openSlotFor } from "./firstLineup";
import { pickFirstLineupAgain } from "./lineups";
import { heldShapesOf, rowInForce, savedGapsIn, writeRowFor } from "./lineupRows";

// Where a draft pick goes in his team's lineup (spec/05, The pitch, `S05.49`): "when a team is
// drafting they just start filling the pitch", a lineup its manager saved mid-draft too (#4401).

/** After the team's draft pick `playerCode` joins its squad: a first lineup is picked again. In one
 *  its manager saved mid-draft, everyone stays where he put him and the pick takes an open slot he
 *  plays (`openSlotFor`), on his best-star role; with none, the row is left as it is and he joins
 *  the end of the bench as lineup.ts's `reconciled` reads him. Nothing is written once the season
 *  is over. */
export async function placeDraftPick(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, playerCode: number): Promise<void> {
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  if (next.kind !== "open") return;
  const row = await rowInForce(ctx, leagueId, teamId, next.gameweek);
  if (row === null || row.firstLineup === true) return pickFirstLineupAgain(ctx, leagueId, teamId);
  const rules = next.season.inGameweek(next.gameweek);
  const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, [playerCode]);
  if (mode.classic && (mode.lines.get(playerCode) ?? null) === null) return;
  const squad = await squadCodes(ctx, teamId);
  // A starter gone from the squad, by a pick undone, leaves his slot open.
  const placed = row.starters.filter((starter) => starter.playerCode !== playerCode && squad.includes(starter.playerCode)).map(heldCell);
  const classic = row.classic === undefined ? undefined : classicFormationsOf(rules).find(({ name }) => name === row.classic);
  const shapes = classic === undefined ? [...rules.presets.map(({ cells }) => cells), ...heldShapesOf(row)] : [classic.cells];
  const ownPositions = positions.get(playerCode) ?? [];
  const cell = openSlotFor(ownPositions, placed, shapes);
  if (cell === null) return;
  const starsOf = await starsLookupIn(ctx, [playerCode], gameModeOf(rules));
  const starters = [
    ...row.starters.filter((starter) => starter.playerCode !== playerCode && !sameCell(starter, cell)),
    droppedStarter(playerCode, cell, [...placed, cell], starsOf(playerCode), ownPositions),
  ];
  const kept = stillKept(row, starters);
  // The rest of the row stays as its manager left it, carried on to a new row as a save would be.
  await writeRowFor(ctx, leagueId, teamId, next.gameweek, row, () => ({
    starters,
    bench: row.bench.filter((code) => code !== playerCode),
    classic: row.classic,
    instructions: row.instructions,
    keptOutOfPosition: kept.length > 0 ? kept : undefined,
    firstLineup: undefined,
    managersEleven: row.managersEleven,
    savedGaps: savedGapsIn(row, starters),
    subsShape: row.subsShape,
  }));
}
