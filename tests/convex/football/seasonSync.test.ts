import { expect, test } from "vitest";
import { SPORTMONKS_SYNC_FAILED_LOG } from "../../../convex/football/sportmonks/sportmonksSync";
import { SM_STATE } from "../../../convex/football/sportmonks/sportmonksIds";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { crowdedSeason, held, heldCounts, losesItsHomeClub, NOTHING_CHANGED, sideOf, syncRun, syncWith, TEAMS_READ } from "../../support/convex/seasonSync.harness";
import { clubIn, CLUB_CODE, FIXTURE_CODE, matchesOf, matchIn, PLAYER_CODE, recordedOpening, RECORDED_COUNT, seasonRounds } from "../../support/recorded/season.payloads";
import { freshConvex, refusedError, silenceConsoleError } from "../../support/convex/test.harness";

// The six-hourly read (sportmonksSync.ts) on the Premier League's recorded season.

const { saka: SAKA } = PLAYER_CODE;
const NEXT_SEASON_ROUND_IDS = 1000;
const all = (count: number) => ({ received: count, inserted: count, updated: 0, marked: 0, unmarked: 0 });

test("S20.39 every club, player, match and gameweek a sync writes is the Premier League's", async () => {
  const t = freshConvex();

  await syncWith(t, recordedOpening());

  for (const rows of Object.values(await held(t))) {
    expect(new Set(rows.map(({ competition }) => competition))).toEqual(new Set([PREMIER_LEAGUE]));
  }
});

test("a sync fills clubs, players, fixtures and gameweeks, and records what it wrote", async () => {
  const t = freshConvex();

  const outcome = await syncWith(t, recordedOpening());

  const { clubs, players, fixtures, rounds } = RECORDED_COUNT;
  expect(outcome).toEqual({
    ok: true,
    clubs: all(clubs),
    players: all(players),
    fixtures: all(fixtures),
    rounds: all(rounds),
    scores: { received: fixtures, written: fixtures, problems: [] },
    // No Premier League table is recorded (seasonSync.harness.ts).
    standings: { received: 0, inserted: 0, updated: 0 },
  });
  expect(await heldCounts(t)).toEqual(RECORDED_COUNT);
});

test("each run row says whether the cron or a hand started it, and when it ran", async () => {
  const t = freshConvex();
  const before = Date.now();

  const byHand = await syncRun(t, recordedOpening());
  const byCron = await syncRun(t, recordedOpening(), undefined, "cron");

  expect(byHand.trigger).toBe("manual");
  expect(byCron.trigger).toBe("cron");
  for (const run of [byHand, byCron]) {
    expect(run.ranAt).toBeGreaterThanOrEqual(before);
    expect(run.ranAt).toBeLessThanOrEqual(Date.now());
  }
});

test("a re-run of the same payloads writes nothing and leaves every row as it was", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const before = await held(t);

  const outcome = await syncWith(t, recordedOpening());

  expect(outcome).toMatchObject({ ok: true, clubs: NOTHING_CHANGED, players: NOTHING_CHANGED, fixtures: NOTHING_CHANGED, rounds: NOTHING_CHANGED });
  expect(await held(t)).toEqual(before);
});

test("a round sent under a new id changes nothing, because every round is held by its number", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const before = await held(t);

  const renumbered = recordedOpening();
  for (const round of seasonRounds(renumbered)) round.id += NEXT_SEASON_ROUND_IDS;
  const outcome = await syncWith(t, renumbered);

  expect(outcome).toMatchObject({ ok: true, fixtures: NOTHING_CHANGED, rounds: NOTHING_CHANGED });
  expect(await held(t)).toEqual(before);
});

test("a player who changes clubs is updated in his own row, not added again", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());

  const transfer = recordedOpening();
  const arsenal = clubIn(transfer, CLUB_CODE.arsenal);
  const saka = arsenal.players!.find(({ player_id }) => player_id === SAKA)!;
  arsenal.players = arsenal.players!.filter((man) => man !== saka);
  clubIn(transfer, CLUB_CODE.manCity).players!.push(saka);
  const outcome = await syncWith(t, transfer);

  expect(outcome).toMatchObject({ ok: true, players: { received: RECORDED_COUNT.players, inserted: 0, updated: 1 } });
  const sakas = (await held(t)).players.filter((player) => player.code === SAKA);
  expect(sakas).toHaveLength(1);
  expect(sakas[0].clubCode).toBe(CLUB_CODE.manCity);
});

test("a player's new injury updates his row, out with its name and his expected return (#381, #1420)", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());

  const injured = recordedOpening();
  clubIn(injured, CLUB_CODE.arsenal).sidelined!.push({ id: 1, player_id: SAKA, category: "injury", completed: false, end_date: "2026-11-22", type: { id: 1, name: "Hamstring injury" } });
  const outcome = await syncWith(t, injured);

  expect(outcome).toMatchObject({ ok: true, players: { inserted: 0, updated: 1 } });
  expect((await held(t)).players.find((player) => player.code === SAKA)).toMatchObject({ availabilityReason: "Hamstring injury - Expected back 22 Nov", availability: "out" }); // one-home-ok: worked out from the feed, not the preview's
});

test("a rescheduled match and its moved deadline are updated in their own rows", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());

  // Gameweek 8's opener moves back a day, and its round's first kickoff with it.
  const newKickoff = Date.parse("2026-10-24T19:00:00Z");
  const moved = recordedOpening();
  Object.assign(matchIn(moved, FIXTURE_CODE.ipswichVForest), { starting_at: "2026-10-24 19:00:00", starting_at_timestamp: newKickoff / 1000 });
  const outcome = await syncWith(t, moved);

  expect(outcome).toMatchObject({
    ok: true,
    fixtures: { received: RECORDED_COUNT.fixtures, inserted: 0, updated: 1 },
    rounds: { received: RECORDED_COUNT.rounds, inserted: 0, updated: 1 },
  });
  const rows = await held(t);
  expect(rows.fixtures.find(({ code }) => code === FIXTURE_CODE.ipswichVForest)?.kickoff).toBe(newKickoff);
  expect(rows.rounds.find(({ number }) => number === 8)?.deadline).toBe(newKickoff);
});

test("a corrected name, a postponed match and a changed club are each updated on re-sync", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());

  // One field per row, so each field's change is counted on its own.
  const corrected = recordedOpening();
  const [club1, club2] = corrected.teams;
  const [player1, player2] = corrected.teams.flatMap((team) => team.players!);
  const [newHome, newAway, postponed] = matchesOf(corrected);
  const playingIn = new Set(matchesOf(corrected).flatMap((match) => match.participants!.map(({ id }) => id)));
  const idleClub = corrected.teams.find((team) => !playingIn.has(team.id))!;
  club1.name = "Renamed FC";
  club2.short_code = "XXX";
  player1.player!.display_name = "Corrected";
  player2.player!.name = "Respelt";
  postponed.state_id = SM_STATE.postponed;
  sideOf(newHome, "home").id = idleClub.id;
  sideOf(newAway, "away").id = idleClub.id;
  const outcome = await syncWith(t, corrected);

  expect(outcome).toMatchObject({
    ok: true,
    clubs: { inserted: 0, updated: 2 },
    players: { inserted: 0, updated: 2 },
    fixtures: { inserted: 0, updated: 3 },
  });
  expect((await held(t)).fixtures.find(({ code }) => code === postponed.id)?.kickoff).toBeNull();
});

test("a failed fetch is recorded and logged, and nothing is written", async () => {
  const error = silenceConsoleError();
  const t = freshConvex();

  const outcome = await syncWith(t, recordedOpening(), TEAMS_READ);

  expect(outcome).toEqual({ ok: false, error: refusedError(TEAMS_READ) });
  expect(error).toHaveBeenCalledWith(expect.stringContaining(SPORTMONKS_SYNC_FAILED_LOG));
  expect(await held(t)).toEqual({ clubs: [], players: [], fixtures: [], rounds: [] });
});

test("a payload whose shape has changed is recorded as a failure too", async () => {
  silenceConsoleError();
  const t = freshConvex();
  const changed = recordedOpening();
  const refusal = losesItsHomeClub(changed);

  const outcome = await syncWith(t, changed);

  expect(outcome).toEqual({ ok: false, error: refusal });
  expect((await held(t)).fixtures).toEqual([]);
});

test("more players than one batch holds are all written, each once", async () => {
  const t = freshConvex();
  const { payloads: crowded, count } = crowdedSeason();

  const outcome = await syncWith(t, crowded);

  expect(outcome).toMatchObject({ ok: true, players: { received: count, inserted: count, updated: 0 } });
  const codes = (await held(t)).players.map((player) => player.code);
  expect(new Set(codes).size).toBe(count);
  expect(codes).toHaveLength(count);
});
