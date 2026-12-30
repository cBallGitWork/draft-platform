import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { gameModeOf } from "../rules/gameMode";
import { playerByCode, type PlayerCode } from "../football/clubs/players";
import { flagOf, isInjured } from "./playerAvailability";
import { squadCodes } from "../squads/squadPlace";
import { droppedStarter } from "./bestRole";
import { starsLookupIn } from "../stars/playerStars";
import type { RoleStars } from "./starsShape";
import { firstSubFor, holdsPositionIn } from "../lineup/autoSubs";
import { namedCodes, reconciled, stillKept, type Lineup, type PlayerPositions, type RulesInMode } from "../lineup/lineup";
import { withLinesStoodOn } from "../lineup/standing";
import { lineupPlayersIn } from "./lineupPlayers";
import { managersElevenOf, rowInForce, savedGapsIn, writeRowFor } from "../lineup/lineupRows";
import { pickFirstLineupAgain } from "../lineup/lineups";
import { heldCell, playsCell } from "../lineup/pitch";

// A man signed for a starter goes straight into his slot (spec/05 `S05.76`): a free agent pickup
// (../waivers/freeAgents.ts) or a bid won (../waivers/waiverRun.ts) that names a starter to drop.
// A trade that takes a starter hands his slot on the same way, to the men who came in it (`S05.78`,
// ../trades/tradeReview.ts). A starter dropped with nobody signed for him hands his slot to the first
// sub (`S05.79`, ../waivers/waivers.ts `drop`), as does one the commissioner releases or moves to
// another team (`S05.92`, ../squads/squads.ts). Every other way into a squad leaves him at the end of the bench
// (../lineup/lineup.ts `reconciled`).

/** A signing and the man dropped for him. */
export type Swap = { signed: PlayerCode; dropped: PlayerCode };

/** A trade as one team sees it: the men who came in and those who left, each in the trade's order. */
export type TradedSides = { arriving: readonly PlayerCode[]; departed: readonly PlayerCode[] };

/** A starter's slot handed on: the man who left it and, in order, the men who may take it. A
 *  signing's slot stays as it is when its man already started in the lineup as saved
 *  (`keptIfStarting`); a trade's goes to the first sub once every man who came in starts. */
type Handover = { dropped: PlayerCode; arriving: readonly PlayerCode[]; keptIfStarting: boolean };

type Eleven = Pick<Doc<"lineups">, "starters" | "bench">;

/** What a signing is judged by: everyone the lineup names or the squad holds, with their
 *  positions (in classic mode their lines, in `rules.mode`) and stars, and who is in the squad now
 *  in the order they joined, so a man the saved bench still names after he left never comes on and
 *  one it doesn't name yet can, and which of them have the red cross (spec/05 `S05.95`). */
export interface SigningPlayers {
  positions: PlayerPositions;
  rules: RulesInMode;
  ratingsOf: (playerCode: PlayerCode) => readonly RoleStars[];
  inSquad: ReadonlySet<PlayerCode>;
  injured: ReadonlySet<PlayerCode>;
}

/** The lineup after each man signed for a starter, the swaps taken in the order they were made. In
 *  a normal league he takes the slot if he can play it, on the role he'd get dropped into it on; in
 *  a classic league if the eleven stays valid, whatever his line. If not, the first sub in bench
 *  order comes in, picked as auto-subs pick but a fit man before an injured one, and he joins the
 *  end of the bench; if no sub can come in legally the slot stays empty. Null if nobody goes in. Pure. */
export function withSigningsIn(lineup: Eleven, swaps: readonly Swap[], players: SigningPlayers): Eleven | null {
  return withHandoversIn(lineup, swaps.map(({ signed, dropped }) => ({ dropped, arriving: [signed], keptIfStarting: true })), players);
}

/** The lineup after a trade, as after signings: each starter who left, in lineup order, hands his
 *  slot to the first man who came in, in the trade's order, who fits it, or else to the first sub.
 *  Null if nobody goes in. Pure. */
export function withTradeIn(lineup: Eleven, { arriving, departed }: TradedSides, players: SigningPlayers): Eleven | null {
  const handovers = lineup.starters.filter(({ playerCode }) => departed.includes(playerCode)).map(({ playerCode }) => ({ dropped: playerCode, arriving, keptIfStarting: false }));
  return withHandoversIn(lineup, handovers, players);
}

/** The lineup after a starter is dropped with nobody signed for him: the first sub in bench order
 *  comes in, picked as auto-subs pick; if no sub can come in legally the slot stays empty. Null if
 *  nobody goes in, as when the man dropped was on the bench. Pure. */
export function withDropIn(lineup: Eleven, dropped: PlayerCode, players: SigningPlayers): Eleven | null {
  return withHandoversIn(lineup, [{ dropped, arriving: [], keptIfStarting: false }], players);
}

function withHandoversIn(lineup: Eleven, handovers: readonly Handover[], players: SigningPlayers): Eleven | null {
  const { positions, rules, ratingsOf, inSquad, injured } = players;
  let { starters, bench } = lineup;
  let anyIn = false;
  for (const [index, { dropped, arriving, keptIfStarting }] of handovers.entries()) {
    const slot = starters.find(({ playerCode }) => playerCode === dropped);
    if (slot === undefined) continue;
    // One back since the lineup was saved may still be named in it: his old slot is his. One who
    // came on earlier in this run, for another man's slot he couldn't play, leaves this one to the
    // first sub (`S05.76`).
    if (keptIfStarting && arriving.every((code) => lineup.starters.some(({ playerCode }) => playerCode === code))) continue;
    const free = arriving.filter((code) => !starters.some(({ playerCode }) => playerCode === code));
    const heldBack = rules.mode.classic ? [] : fittingTheirOwnSlot(handovers.slice(index + 1), starters, positions);
    const before: Lineup = { starters, bench: benchAsShown(starters, bench, inSquad).filter((playerCode) => !free.includes(playerCode) && !heldBack.includes(playerCode)) };
    const canComeOn = (playerCode: PlayerCode) => inSquad.has(playerCode) && holdsPositionIn(rules.mode, positions, playerCode);
    const subs = fitFirst(before.bench.filter(canComeOn), injured);
    const comers = free.filter(canComeOn);
    const fitting = rules.mode.classic ? undefined : comers.find((code) => playsCell(positions.get(code) ?? [], slot));
    const after: Lineup | undefined =
      fitting !== undefined
        ? { starters: starters.map((starter) => (starter === slot ? droppedStarter(fitting, slot, starters, ratingsOf(fitting), positions.get(fitting) ?? []) : starter)), bench: before.bench }
        : firstSubFor(before, slot, rules.mode.classic ? [...comers, ...subs] : subs, positions, rules, ratingsOf)?.lineup;
    if (after === undefined) continue;
    // Each left in place keeps the line he was set on; the man coming on has none, so he takes his
    // line today when the row is written, as all do if the new eleven misses a limit on the lines
    // set (`withLinesStoodOn`, spec/22 `S22.6`).
    starters = after.starters.map(({ playerCode, role, line, ...cell }) => ({ playerCode, ...heldCell(cell), ...(role !== undefined && { role }), ...(line !== undefined && { line }) }));
    // A man the saved bench didn't name stays unnamed, so every one who joined, this run's signings
    // among them, ends the bench in the order he joined (spec/05).
    bench = after.bench.filter((playerCode) => playerCode !== dropped && bench.includes(playerCode));
    anyIn = true;
  }
  return anyIn ? { starters, bench: benchAsShown(starters, bench, inSquad) } : null;
}

/** The men later handovers bring in who can play the slot of the starter each is handed, kept off
 *  the bench meanwhile so an earlier slot never takes one from his own (`S05.76`). One who can't
 *  play it can still come on as a sub, as can a man signed for a bench man. Normal leagues only. */
const fittingTheirOwnSlot = (later: readonly Handover[], starters: Eleven["starters"], positions: PlayerPositions): PlayerCode[] =>
  later.flatMap(({ dropped, arriving }) => {
    const slot = starters.find(({ playerCode }) => playerCode === dropped);
    return slot === undefined ? [] : arriving.filter((code) => playsCell(positions.get(code) ?? [], slot));
  });

/** The subs to try, fit men before injured ones, each in bench order (spec/05 `S05.95`). Only who
 *  is tried is sorted: the bench keeps its manager's order. */
const fitFirst = (subs: readonly PlayerCode[], injured: ReadonlySet<PlayerCode>): PlayerCode[] => [
  ...subs.filter((code) => !injured.has(code)),
  ...subs.filter((code) => injured.has(code)),
];

/** The bench as Tactics shows it (`reconciled`): every man in the squad the lineup doesn't name at
 *  its end, in the order he joined, so one signed since the lineup was saved, or earlier in the
 *  same run, can come on (spec/05 `S05.76`, `S05.79`). */
const benchAsShown = (starters: Eleven["starters"], bench: readonly PlayerCode[], inSquad: ReadonlySet<PlayerCode>): PlayerCode[] =>
  reconciled({ starters, bench }, [...inSquad]).lineup.bench;

/** After a team's signings, in the order they were made: its first lineup is picked again if it
 *  still holds one, and in a saved lineup each man signed for a starter takes his slot, or the first
 *  sub does, from the next gameweek not yet begun. The rest of the lineup stays as its manager set it. */
export async function lineupAfterSigning(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, swaps: readonly Swap[]): Promise<void> {
  await lineupAfterArrivals(ctx, leagueId, teamId, swaps.length === 0 ? null : { arriving: swaps.map(({ signed }) => signed), inLineup: (row, players) => withSigningsIn(row, swaps, players) });
}

/** After a trade, as after signings: each starter who left hands his slot on (`withTradeIn`), from
 *  the next gameweek not yet begun. */
export async function lineupAfterTrade(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, sides: TradedSides): Promise<void> {
  await lineupAfterArrivals(ctx, leagueId, teamId, { arriving: sides.arriving, inLineup: (row, players) => withTradeIn(row, sides, players) });
}

/** After a drop with nobody signed for him, as after signings: a starter dropped hands his slot to
 *  the first sub (`withDropIn`), from the next gameweek not yet begun. Returns what that did to the
 *  eleven, null if it didn't change: the man was on the bench, the season is over or the team is
 *  still on its first lineup. */
export async function lineupAfterDrop(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, dropped: PlayerCode): Promise<DropOutcome | null> {
  const changed = await lineupAfterArrivals(ctx, leagueId, teamId, { arriving: [], inLineup: (row, players) => withDropIn(row, dropped, players) });
  if (changed === null) return null;
  const { fromGameweek, before, after } = changed;
  // withDropIn changes nothing both for a bench man and for a starter nobody can replace.
  const wasStarter = before.starters.some(({ playerCode }) => playerCode === dropped);
  if (after === null) return wasStarter ? { fromGameweek, cameIn: null } : null;
  const cameIn = after.starters.find(({ playerCode }) => !before.starters.some((starter) => starter.playerCode === playerCode));
  if (cameIn === undefined) throw new Error(`Team ${teamId}'s eleven changed when ${dropped} was dropped, but nobody new is in it`);
  return { fromGameweek, cameIn: cameIn.playerCode };
}

/** What a drop did to the eleven from `fromGameweek`: the sub who came in for the starter, or null
 *  when his slot is left empty (spec/16 `S16.22`, `S16.23`). */
type DropOutcome = { fromGameweek: number; cameIn: PlayerCode | null };

/** The eleven in force from `fromGameweek` before the arrivals and, if they changed it, after. */
type ElevenChanged = { fromGameweek: number; before: Eleven; after: Eleven | null };

async function lineupAfterArrivals(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  arrivals: { arriving: readonly PlayerCode[]; inLineup: (row: Eleven, players: SigningPlayers) => Eleven | null } | null,
): Promise<ElevenChanged | null> {
  await pickFirstLineupAgain(ctx, leagueId, teamId);
  if (arrivals === null) return null;
  const next = await saveGameweekOf(ctx, leagueId, Date.now());
  if (next.kind !== "open") return null;
  const { season, gameweek: fromGameweek } = next;
  const row = await rowInForce(ctx, leagueId, teamId, fromGameweek);
  if (row === null || row.firstLineup === true) return null;
  const rules = season.inGameweek(fromGameweek);
  const squad = await squadCodes(ctx, teamId);
  const codes = [...new Set([...namedCodes(row), ...(row.asLeft === undefined ? [] : namedCodes(row.asLeft)), ...arrivals.arriving, ...squad])];
  const { positions, mode } = await lineupPlayersIn(ctx, leagueId, rules, codes);
  const players: SigningPlayers = {
    positions,
    rules: { areaLimits: rules.areaLimits, mode },
    ratingsOf: await starsLookupIn(ctx, codes, gameModeOf(rules)),
    inSquad: new Set(squad),
    injured: await injuredIn(ctx, codes),
  };
  const changed = arrivals.inLineup(row, players);
  // The lineup the auto team goes back to takes the same move, so one signed for a man it has on the
  // bench starts once it does (spec/09 `S09.16`).
  const leftChanged = row.asLeft === undefined ? null : arrivals.inLineup(row.asLeft, players);
  const asLeft = row.asLeft === undefined || leftChanged === null ? row.asLeft : { ...row.asLeft, starters: withLinesStoodOn(leftChanged.starters, mode), bench: leftChanged.bench, savedGaps: savedGapsIn(row.asLeft, leftChanged.starters) };
  if (changed === null && leftChanged === null) return { fromGameweek, before: row, after: null };
  const lineup = changed ?? { starters: row.starters, bench: row.bench };
  const kept = stillKept(row, lineup.starters);
  await writeRowFor(ctx, leagueId, teamId, fromGameweek, row, () => ({
    ...lineup,
    starters: withLinesStoodOn(lineup.starters, mode),
    classic: row.classic,
    instructions: row.instructions,
    keptOutOfPosition: kept.length > 0 ? kept : undefined,
    firstLineup: undefined,
    managersEleven: managersElevenOf(row),
    savedGaps: savedGapsIn(row, lineup.starters),
    subsShape: row.subsShape,
    asLeft,
  }));
  return { fromGameweek, before: row, after: changed };
}

/** Which of `codes` have the red cross now (spec/05 `S05.59`), the admin's say over the feed's
 *  (spec/06 `S06.16`). One the football sync doesn't hold hasn't. */
async function injuredIn(ctx: MutationCtx, codes: readonly PlayerCode[]): Promise<Set<PlayerCode>> {
  const injured = await Promise.all(
    codes.map(async (code) => {
      const player = await playerByCode(ctx, code);
      return player !== null && isInjured(await flagOf(ctx, player));
    }),
  );
  return new Set(codes.filter((_, index) => injured[index]));
}
