import type { Infer } from "convex/values";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { nextOpenGameweek } from "../../../convex/gameweeks/saveGameweek";
import type { fixtureRecord } from "../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, WEEK_MS } from "../../../convex/shared/time";
import { asAdmin } from "./positionsSync.harness";
import { fakeResend, signInDeployment } from "./signIn.harness";
import type { TestConvex } from "./test.harness";

// The rounds and matches the admin's match moves are tried on (gameweeks/matchMoves.ts, #1417).

type Fixture = Infer<typeof fixtureRecord>;

const ROUND_12 = Date.parse("2026-11-21T15:00:00Z");
const ROUNDS = [12, 13, 14, 15];
export const roundStart = (round: number) => ROUND_12 + (round - 12) * WEEK_MS;

/** Two matches a round, one at its start and one two hours on: `round * 10 + 1` and `+ 2`. */
export const MOVE_ROUNDS: Fixture[] = ROUNDS.flatMap((round) => [
  { fixtureId: round * 10 + 1, gameweek: round, homeClubId: 1, awayClubId: 2, kickoff: roundStart(round) },
  { fixtureId: round * 10 + 2, gameweek: round, homeClubId: 3, awayClubId: 4, kickoff: roundStart(round) + 2 * HOUR_MS },
]);
/** Round 14's later match. */
export const LATER_14 = 142;
/** The clubs MOVE_ROUNDS's matches are between, by code 1 to 4. */
const CLUBS = [
  { clubId: 1, name: "Arsenal", shortName: "ARS" },
  { clubId: 2, name: "Spurs", shortName: "TOT" },
  { clubId: 3, name: "Chelsea", shortName: "CHE" },
  { clubId: 4, name: "Fulham", shortName: "FUL" },
];

export const sendMoveRounds = (t: TestConvex, rows: Fixture[] = MOVE_ROUNDS) =>
  t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows });

/** A deployment the day before round 12, holding MOVE_ROUNDS and its clubs. */
export async function matchMovesDeployment(): Promise<TestConvex> {
  const t = await signInDeployment(ROUND_12 - DAY_MS);
  // A league made here sends its commissioner a sign-in link.
  fakeResend();
  await sendMoveRounds(t);
  await t.run(async (ctx) => {
    for (const club of CLUBS) await ctx.db.insert("clubs", club);
  });
  return t;
}

/** The admin moves the match to `gameweek`, or with null clears his move. */
export const moveMatch = async (t: TestConvex, fixtureId: number, gameweek: number | null) =>
  (await asAdmin(t)).mutation(api.gameweeks.matchMoves.move, { fixtureId, gameweek });

/** What says gameweeks have begun: the passed deadlines, the first kickoffs recorded, and the
 *  gameweeks of the deadline letters kept as locked; and the gameweek a save now goes to. */
export const begunGameweeks = (t: TestConvex, leagueId: Id<"leagues">) =>
  t.run(async (ctx) => ({
    passed: (await ctx.db.query("passedDeadlines").collect()).map(({ gameweek }) => gameweek).sort((a, b) => a - b),
    started: (await ctx.db.query("gameweekStarts").collect()).map(({ gameweek }) => gameweek).sort((a, b) => a - b),
    locked: (await ctx.db.query("letters").collect()).flatMap(({ deadline }) => (deadline?.stood === undefined ? [] : [deadline.gameweek])),
    savesTo: await nextOpenGameweek(ctx, leagueId, Date.now()),
  }));
