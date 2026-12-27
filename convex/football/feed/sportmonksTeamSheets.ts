import type { Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { ActionCtx, QueryCtx } from "../../_generated/server";
import { recordSideRun, type SideMatchOutcome, type SideRunOutcome } from "../../admin/sideRuns";
import type { formationPlace, teamSheetMan } from "../../schema";
import { PREMIER_LEAGUE } from "../../shared/competitions";
import { logFailure } from "../../shared/errors";
import { groupedBy } from "../../shared/groupedBy";
import { LINEUPS_OUT_BEFORE_KICKOFF_MS } from "../../shared/time";
import { getData, sides } from "./sportmonks";
import { teamSheetsUrl } from "./sportmonksUrls";
import { lineupMen, type SportmonksMan } from "./sportmonksMatch";
import { lineAndPlace } from "./sportmonksPositions";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { competitionsHeld } from "./sportmonksSync";
import { METADATA } from "./sportmonksIds";

// Each match's team sheets before kickoff (#1426; spec/10, The match page), read by Sportmonks' live
// tick in the hour before it and stored one row a match (football/matches/matchTeamSheets.ts). Sportmonks
// can send a likely eleven first (Forest v Chelsea, 27 Nov 2026, had two men wrong 73 minutes
// before kickoff), so a line-up counts only once Sportmonks marks it confirmed; until then it is as
// if none were out (#2807). Each confirmed read replaces the held sheets, so a change made in the
// warm-up shows; one naming nobody, or one that fails (on the team sheets feed's row), leaves them.

type TeamSheetMan = Infer<typeof teamSheetMan>;
type FormationPlace = Infer<typeof formationPlace>;
type Side = "home" | "away";

/** When a match's sheets start being read. */
export const sheetsOpenAt = (kickoff: number) => kickoff - LINEUPS_OUT_BEFORE_KICKOFF_MS;

/** The matches whose sheets to read at `now`, with their kickoffs, which the feeds page judges the
 *  sheets' lateness by: kicking off within the hour, not yet kicked off. The Premier League's alone,
 *  while it is on, as the match page shows no other's (S20.39). A row from before rows named a
 *  competition is left out: its code may not be Sportmonks', which would take it for another match's. */
export async function dueSheetsAt(ctx: QueryCtx, now: number): Promise<{ fixtureCode: number; kickoff: number }[]> {
  if (!(await competitionsHeld(ctx)).some(({ competition, on }) => on && competition === PREMIER_LEAGUE)) return [];
  const upcoming = ctx.db
    .query("fixtures")
    .withIndex("by_kickoff", (q) => q.gt("kickoff", now).lte("kickoff", now + LINEUPS_OUT_BEFORE_KICKOFF_MS))
    .filter((q) => q.eq(q.field("competition"), PREMIER_LEAGUE));
  const found: { fixtureCode: number; kickoff: number }[] = [];
  // Uncapped, as it stays small: matches kicking off within one hour, at most the ten a final day plays at once.
  for await (const { code, kickoff, droppedAt } of upcoming) {
    if (droppedAt === undefined && kickoff !== null) found.push({ fixtureCode: code, kickoff });
  }
  return found;
}

/** Every due match's sheets read, in one call, and stored, and the run recorded as the team sheets
 *  feed's row (#522); none while no match is due. Never throws: a failure is logged and on the row,
 *  so it never stops a match's points. */
export async function syncTeamSheets(ctx: ActionCtx, token: string, now: number, due: number[]): Promise<void> {
  if (due.length === 0) return;
  await recordSideRun(ctx, "teamSheets", now, await readTeamSheets(ctx, token, due));
}

async function readTeamSheets(ctx: ActionCtx, token: string, due: number[]): Promise<SideRunOutcome> {
  let read: RawFixture[];
  try {
    ({ data: read } = await getData<RawFixture[]>(teamSheetsUrl(due), token));
  } catch (error: unknown) {
    return { ok: false, error: logFailure("the team sheets before kickoff failed", error) };
  }
  const matches: SideMatchOutcome[] = [];
  for (const fixtureCode of due) {
    try {
      const raw = read.find((match) => match.id === fixtureCode);
      if (raw === undefined) throw new Error(`${SPORTMONKS} sent no match ${fixtureCode}`);
      const men = isConfirmed(raw) ? sheetMen(raw) : [];
      if (men.length > 0) {
        // First, so a man no squad has sent is held when the sheets are stored (S20.52).
        const named = lineupMen(raw).map(({ playerId, teamId, name, number }) => ({ playerId, teamId, name, number }));
        await ctx.runMutation(internal.football.matches.footballRows.holdTeamSheetMen, { fixtureCode, men: named });
        await ctx.runMutation(internal.football.matches.matchTeamSheets.store, { fixtureCode, men });
      }
      matches.push({ fixtureCode, ok: true });
    } catch (error: unknown) {
      matches.push({ fixtureCode, ok: false, error: logFailure(`match ${fixtureCode}'s team sheets failed`, error) });
    }
  }
  return { ok: true, matches };
}

const metadataOf = (match: RawFixture, typeId: number) => match.metadata?.find(({ type_id }) => type_id === typeId)?.values;

/** Whether Sportmonks calls the match's line-ups confirmed; one it says nothing of isn't. */
const isConfirmed = (match: RawFixture) => metadataOf(match, METADATA.lineupConfirmed)?.confirmed === true;

/** The men a match's line-ups name, home's first, each side's in Sportmonks' own numbering and then
 *  by id: always the same order, so a read that only shuffles its rows changes nothing. A starter has
 *  his place in his side's formation, for the match page's pitch (spec/10 S10.9), where Sportmonks
 *  sends both; without them he is still on the sheet, but not on the pitch (S10.13). */
export function sheetMen(match: RawFixture): TeamSheetMan[] {
  const teamIds = sides(match);
  const men = lineupMen(match);
  return (["home", "away"] as const).flatMap((side) => {
    const theirs = men.filter((man) => man.teamId === teamIds[side]).toSorted(bySheetNumber);
    const places = placesOf(match, side, theirs);
    return theirs.map(({ playerId, started }) => {
      const place = places.get(playerId);
      return { playerCode: playerId, started, ...(place && { formationPlace: place }) };
    });
  });
}

const bySheetNumber = (one: SportmonksMan, other: SportmonksMan) =>
  (one.formationPosition ?? Infinity) - (other.formationPosition ?? Infinity) || one.playerId - other.playerId;

/** Each starter's place in his side's formation, by his id, each line counted from the side's own
 *  right. Sportmonks counts a line's columns from the right for one side and from the left for the
 *  other (Celtic 1-0 Kilmarnock, 8 Nov 2026: Celtic's right back is in the back line's first column,
 *  Kilmarnock's in its last), but numbers both sides' men from the right, so the numbers say which
 *  way a line's columns run. */
function placesOf(match: RawFixture, side: Side, men: readonly SportmonksMan[]): Map<number, FormationPlace> {
  const places = new Map<number, FormationPlace>();
  const formation = metadataOf(match, METADATA.formation)?.[side];
  if (!formation) return places;
  const drawn = men.flatMap((man) => (man.started && man.formationField !== null ? [{ ...man, ...lineAndPlace(man.formationField, match.id) }] : []));
  for (const [line, row] of groupedBy(drawn, (man) => man.line)) {
    const columns = row.toSorted((one, other) => one.place - other.place);
    const [first, last] = [columns[0].formationPosition, columns[columns.length - 1].formationPosition];
    const fromTheRight = first !== null && last !== null && first > last ? columns.toReversed() : columns;
    fromTheRight.forEach(({ playerId }, place) => places.set(playerId, { formation, line, place }));
  }
  return places;
}
