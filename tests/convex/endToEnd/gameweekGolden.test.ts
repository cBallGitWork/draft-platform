import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { MINUTE_MS, HOUR_MS } from "../../../convex/shared/time";
import { recordedGw6 } from "../../support/recorded/gw6.payloads";
import { FULL_TIME_READ, GAMEWEEK, heldMatch } from "../../support/convex/matchStats.harness";
import { actingAs } from "../../support/convex/leagues.harness";
import { elapse, everyJobRuns } from "../../support/convex/test.harness";
import { DEADLINE, ELEVENS, seasonSyncAt, leagueWorld, liveTickAt, miniBetaLeague } from "../../support/convex/miniBeta.harness";

// The whole-gameweek golden (#527): recorded gameweek 6, played by the mini beta's league of four
// under the scoring set every league plays on (FIRST_SCORING, convex/scoring/firstScoring.ts),
// through the entry points the app and the crons call, to the lock: all 40 men named for Hull v
// Everton and four lent men whose clubs blank. No lineup has a bench, so no auto-sub runs here; the
// bench and the auto-subs are pinned in lineup/autoSubs.test.ts and matchup/matchup.test.ts. Every
// fielded player's points as each matchup shows them, and every head-to-head result, must match
// golden/gameweek6.sportmonks-scores.json, written on 23 Dec 2026 when the replay moved to Sportmonks'
// shape: every fielded player's points as golden/gameweek6.scores.json had them since 31 Oct 2026,
// the draw between the four teams another one, as the league's id seeds it. A refactor near scoring owes it unchanged (docs/REFACTORING.md, Proving nothing changed).
// Why each number is what it is is pinned elsewhere (miniBetaGameweek.test.ts, scoring.test.ts);
// this says none of them moved.

/** One line per row, so a diff of the golden names exactly what moved. */
const rowsJson = (rows: object[]) => `[\n${rows.map((row) => `    ${JSON.stringify(row)}`).join(",\n")}\n  ]`;

/** A whole gameweek replayed: 2.5s alone, past vitest's 5s default on a busy CI shard (#1204). */
const REPLAY_TIMEOUT_MS = 30_000;

test("recorded gameweek 6, every fielded player's points and every head-to-head result, scores as the golden file", async () => {
  const beforeKickoff = () => leagueWorld(recordedGw6(), { beforeKickoff: true });
  const { t, leagueId } = await miniBetaLeague(beforeKickoff());
  await seasonSyncAt(t, DEADLINE + MINUTE_MS, beforeKickoff());
  await liveTickAt(t, FULL_TIME_READ, leagueWorld(recordedGw6()));
  await elapse(t, HOUR_MS);
  await everyJobRuns(t);
  expect((await heldMatch(t)).status?.state).toBe("locked");

  const results = [];
  const players = [];
  for (const email of Object.keys(ELEVENS)) {
    const read = await (await actingAs(t, email)).query(api.matchup.matchup.ofTeam, { leagueId, gameweek: GAMEWEEK });
    if (read?.kind !== "headToHead" || read.game.kind !== "scored") throw new Error(`${email}'s matchup isn't scored: ${JSON.stringify(read)}`);
    const { team, opponent } = read.game;
    if (team.kind !== "team" || opponent.kind !== "team") throw new Error(`${email}'s matchup isn't against a team: ${JSON.stringify(read.game)}`);
    const result = team.points > opponent.points ? "won" : team.points === opponent.points ? "drawn" : "lost";
    results.push({ team: team.teamName, points: team.points, opponent: opponent.teamName, opponentPoints: opponent.points, result, provisional: team.provisional });
    for (const [place, slots] of [["starter", team.lineup.starters], ["bench", team.lineup.bench]] as const) {
      for (const { playerCode, name, area, points, counts } of slots) players.push({ team: team.teamName, place, playerCode, name, area, points, counts });
    }
  }

  const golden = `{\n  "gameweek": ${GAMEWEEK},\n  "headToHeads": ${rowsJson(results)},\n  "players": ${rowsJson(players)}\n}\n`;
  await expect(golden).toMatchFileSnapshot("../../support/golden/gameweek6.sportmonks-scores.json");
}, REPLAY_TIMEOUT_MS);
