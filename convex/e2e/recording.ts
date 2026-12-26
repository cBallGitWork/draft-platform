import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { byKickoff, gameweekFixtures, heldFixturesSeason, isPostponedFixture, seasonFixtures } from "../football/matches/fixtures";
import { refuse } from "../shared/leagueAccess";
import { isCurrent, playerById } from "../football/clubs/players";
import { GOALS, isWhole, OWN_GOALS, type PlayerMatchRecord } from "../stats/matchRecords";
import { isAbandoned, MATCH_RECORDS_MOST, matchRecordsOf, statusOf } from "../stats/matchRecordReads";

// The recording "Play a gameweek" plays from (spec/20 S20.46): last season's gameweek of the same
// number, as the deployment holds it. Each player does exactly what he did then, in his club's match
// now, whoever they play; one the recording lacks didn't play.

/** Why a gameweek can't be played from last season's. */
export const recordingRefusals = {
  none: (gameweek: number) => `There are no recorded matches for gameweek ${gameweek} from last season.`,
  notWhole: (gameweek: number) => `Last season's gameweek ${gameweek} isn't all loaded yet. Load it first.`,
} as const;

/** A match to play: its score, and what each man in it did. */
export type CastMatch = { fixtureId: number; homeGoals: number; awayGoals: number; records: PlayerMatchRecord[] };
type TargetMatch = Pick<Doc<"fixtures">, "fixtureId" | "homeClubId" | "awayClubId" | "kickoff">;

/** `recorded`, each recorded match's records in kickoff order, played out in the gameweek's
 *  `matches`. `clubNow` is each player's club today, none for one who has left. A man in two recorded
 *  matches does what he did in the first he played in; one whose club plays twice now plays in the
 *  first; one whose club has no match doesn't play. A match's score is its players' goals added up,
 *  an own goal to the other side. Pure. */
export function castRecording(recorded: readonly (readonly PlayerMatchRecord[])[], clubNow: ReadonlyMap<number, number>, matches: readonly TargetMatch[]): CastMatch[] {
  const did = new Map<number, PlayerMatchRecord>();
  for (const record of recorded.flat()) {
    const held = did.get(record.playerId);
    if (isWhole(record) && (held === undefined || (held.played !== true && record.played === true))) did.set(record.playerId, record);
  }
  const inOrder = byKickoff(matches);
  const cast = new Map<number, PlayerMatchRecord[]>(inOrder.map(({ fixtureId }) => [fixtureId, []]));
  for (const [playerId, { started, played, arrived, stats }] of did) {
    const clubId = clubNow.get(playerId);
    const match = inOrder.find(({ homeClubId, awayClubId }) => clubId === homeClubId || clubId === awayClubId);
    if (match !== undefined) cast.get(match.fixtureId)!.push({ playerId, fixtureId: match.fixtureId, clubId, started, played, arrived, stats });
  }
  return inOrder.map(({ fixtureId, homeClubId, awayClubId }) => {
    const records = cast.get(fixtureId)!;
    if (records.length > MATCH_RECORDS_MOST) throw new Error(`Match ${fixtureId} would hold ${records.length} records, more than ${MATCH_RECORDS_MOST}`);
    const summed = (stat: string, side: number) => records.filter(({ clubId }) => clubId === side).reduce((sum, { stats }) => sum + (stats[stat] ?? 0), 0);
    const goals = (side: number, other: number) => summed(GOALS, side) + summed(OWN_GOALS, other);
    return { fixtureId, homeGoals: goals(homeClubId, awayClubId), awayGoals: goals(awayClubId, homeClubId), records };
  });
}

/** The gameweek's matches with a kickoff time, each as last season's gameweek of the same number has
 *  it played, and which season that was. Refused unless every match of that gameweek is loaded whole. */
export async function recordingFor(ctx: QueryCtx, gameweek: number): Promise<{ recordedSeason: number; matches: CastMatch[] }> {
  const season = await heldFixturesSeason(ctx);
  if (season === null) return refuse(recordingRefusals.none(gameweek));
  const recordedSeason = season - 1;
  const recorded: Doc<"playerMatchStats">[][] = [];
  let missing = 0;
  const lastSeasons = await seasonFixtures(ctx, recordedSeason, "some would be missing from the recording");
  const lastKickoff = lastSeasons.at(-1)?.kickoff ?? 0;
  for (const match of lastSeasons) {
    // A past season's matches are all marked dropped once it is over, those the feed took back earlier.
    const takenBack = match.droppedAt !== undefined && match.droppedAt < lastKickoff;
    if (match.gameweek !== gameweek || takenBack || (await isAbandoned(ctx, match.fixtureId))) continue;
    if ((await statusOf(ctx, match.fixtureId))?.state === "locked") recorded.push(await matchRecordsOf(ctx, match.fixtureId, "the recording"));
    else missing += 1;
  }
  if (recorded.length === 0) refuse(recordingRefusals.none(gameweek));
  if (missing > 0) refuse(recordingRefusals.notWhole(gameweek));
  const clubNow = new Map<number, number>();
  for (const { playerId } of recorded.flat()) {
    const player = clubNow.has(playerId) ? null : await playerById(ctx, playerId);
    if (player !== null && isCurrent(player)) clubNow.set(playerId, player.clubId);
  }
  const matches = (await gameweekFixtures(ctx, gameweek, "some wouldn't be played")).filter((match) => !isPostponedFixture(match));
  return { recordedSeason, matches: castRecording(recorded, clubNow, matches) };
}
