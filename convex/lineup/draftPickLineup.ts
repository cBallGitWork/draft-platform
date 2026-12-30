import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { squadCodes } from "../squads/squadPlace";
import { lineupPlayersIn } from "../shared/lineupPlayers";
import { gameModeOf } from "../rules/gameMode";
import { classicFormationsOf } from "../rules/firstRules";
import { starsLookupIn } from "../stars/playerStars";
import { droppedStarter } from "../shared/bestRole";
import { emptySlotsAfterPick, isEmptySlot } from "./emptySlots";
import { namedCodes, STARTER_COUNT, stillKept, type ClassicLineup } from "./lineup";
import { withLinesSet } from "./standing";
import { ALL_CELLS, heldCell, LINE_CELL, sameCell, type Cell } from "./pitch";
import { leavesRoomForMinimums, openSlotFor } from "./firstLineup";
import type { Line } from "../shared/lineNames";
import { pickFirstLineupAgain } from "./lineups";
import { heldShapesOf, rowInForce, savedGapsIn, writeRowFor } from "./lineupRows";

// Where a draft pick goes in his team's lineup (spec/05, The pitch, `S05.49`): "when a team is
// drafting they just start filling the pitch", a lineup its manager saved mid-draft too (#4401),
// and where an undone one leaves it (#4495).

type Starters = Doc<"lineups">["starters"];

/** After the team's draft pick `playerCode` joins its squad: a first lineup is picked again. In one
 *  its manager saved mid-draft, everyone stays where he put him and the pick takes an open slot he
 *  plays (`openSlotFor`), on his best-star role, or in classic mode a free place (`classicPlaceFor`).
 *  With none, he joins the end of the bench as lineup.ts's `reconciled` reads him. A man the row
 *  names who has left the squad, by a pick undone, is named no more. The slots he saved empty that
 *  the pick doesn't take stay empty on the row (`emptySlotsAfterPick`; `S05.94`). Nothing is written once the
 *  season is over. */
export async function placeDraftPick(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, playerCode: number): Promise<void> {
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  if (next.kind !== "open") return;
  const row = await rowInForce(ctx, leagueId, teamId, next.gameweek);
  if (row === null || row.firstLineup === true) return pickFirstLineupAgain(ctx, leagueId, teamId);
  const rules = next.season.inGameweek(next.gameweek);
  const squad = await squadCodes(ctx, teamId);
  const inSquad = row.starters.filter((starter) => starter.playerCode !== playerCode && squad.includes(starter.playerCode));
  const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, [playerCode, ...inSquad.map((starter) => starter.playerCode)]);
  const placed = inSquad.map(heldCell);
  const classic = row.classic === undefined ? undefined : classicFormationsOf(rules).find(({ name }) => name === row.classic);
  const shapes = classic === undefined ? [...heldShapesOf(row), ...rules.presets.map(({ cells }) => cells)] : [classic.cells];
  const ownPositions = positions.get(playerCode) ?? [];
  const slot = () => openSlotFor(ownPositions, placed, shapes);
  const cell = mode.classic ? classicPlaceFor(playerCode, inSquad, mode, slot) : slot();
  if (cell === null) return;
  const starsOf = await starsLookupIn(ctx, [playerCode], gameModeOf(rules));
  const starters = withLinesSet([...inSquad, droppedStarter(playerCode, cell, [...placed, cell], starsOf(playerCode), ownPositions)], mode);
  const gaps = emptySlotsAfterPick(row.starters, starters, shapes, mode.classic);
  await writeSavedRow(ctx, leagueId, teamId, next.gameweek, row, { starters, gaps, bench: row.bench.filter((code) => code !== playerCode && squad.includes(code)) });
}

/** Where a classic pick starts in a saved lineup, whatever places the others hold: classic has no
 *  formations (spec/22 `S22.8`), so while it has fewer than eleven, his line stays inside its
 *  maximum and the places left after him still cover every line short of its minimum (`S22.9`;
 *  #4585), the slot `tidy` gives, else a free place in his line's area, else any free place; null
 *  for the bench, as for one with no line, so a place stays open for the line still short. */
export function classicPlaceFor(playerCode: number, starters: Starters, { lines, lineLimits }: ClassicLineup, tidy: () => Cell | null): Cell | null {
  const line = lines.get(playerCode) ?? null;
  if (line === null || starters.length >= STARTER_COUNT) return null;
  const counts = new Map<Line, number>([[line, 1]]);
  for (const starter of starters) {
    const held = lines.get(starter.playerCode) ?? null;
    if (held !== null) counts.set(held, (counts.get(held) ?? 0) + 1);
  }
  if (counts.get(line)! > lineLimits[line].maximum) return null;
  if (!leavesRoomForMinimums(counts, STARTER_COUNT - starters.length - 1, lineLimits)) return null;
  const free = ALL_CELLS.filter((cell) => !starters.some((starter) => sameCell(starter, cell)));
  return tidy() ?? free.find((cell) => cell.area === LINE_CELL[line].area) ?? free[0] ?? null;
}

/** After a pick is undone and `playerCode` has left `teamId`'s squad (spec/04, The draft room): a
 *  first lineup is picked again, and a lineup its manager saved mid-draft names him nowhere, at
 *  once, so he never stands in it as a twelfth man (#4495), and the slot he took is empty again
 *  (`emptySlotsAfterPick`; `S05.94`). */
export async function takeOutUndonePick(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, playerCode: number): Promise<void> {
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  if (next.kind !== "open") return;
  const row = await rowInForce(ctx, leagueId, teamId, next.gameweek);
  if (row === null || row.firstLineup === true) return pickFirstLineupAgain(ctx, leagueId, teamId);
  if (!namedCodes(row).includes(playerCode)) return;
  const starters = row.starters.filter((starter) => starter.playerCode !== playerCode && !isEmptySlot(starter));
  const bench = row.bench.filter((code) => code !== playerCode);
  const gaps = emptySlotsAfterPick(row.starters, starters, [], gameModeOf(next.season.inGameweek(next.gameweek)).classic);
  await writeSavedRow(ctx, leagueId, teamId, next.gameweek, row, { starters, gaps, bench });
}

/** The saved `row` with these starters, `gaps` held empty and bench, the rest of it as its manager left it, carried
 *  on to a new row as a save would be. */
async function writeSavedRow(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  gameweek: number,
  row: Doc<"lineups">,
  { starters, gaps, bench }: { starters: Starters; gaps: Starters; bench: number[] },
): Promise<void> {
  const kept = stillKept(row, starters);
  const savedGaps = [...(savedGapsIn(row, starters) ?? []), ...gaps.map(({ playerCode }) => playerCode)];
  await writeRowFor(ctx, leagueId, teamId, gameweek, row, () => ({
    starters: [...starters, ...gaps],
    bench,
    classic: row.classic,
    instructions: row.instructions,
    keptOutOfPosition: kept.length > 0 ? kept : undefined,
    firstLineup: undefined,
    managersEleven: row.managersEleven,
    savedGaps: savedGaps.length > 0 ? savedGaps : undefined,
    subsShape: row.subsShape,
    // Mid-draft the auto team sets no lineup (`S09.15`), so there is none to go back to.
    asLeft: undefined,
  }));
}
