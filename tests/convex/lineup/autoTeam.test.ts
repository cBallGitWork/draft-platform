import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { MutationCtx } from "../../../convex/_generated/server";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { autoTeamLetters, autoTeamRefusals, autoTeamSwitchedWords } from "../../../convex/lineup/autoTeamWords";
import { managersElevenOf, rowInForce } from "../../../convex/lineup/lineupRows";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { lineupAfterSigning, lineupAfterTrade } from "../../../convex/shared/signedIn";
import type { Availability } from "../../../convex/shared/playerAvailability";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { gameweekOver, holdGameweeks, KICKS_OFF_IN } from "../../support/convex/leagueRules.harness";
import { deletes } from "../../support/convex/leagueDeletion.harness";
import { ADMIN, COMMISSIONER, actingAs, addManager, lettersTo, teamName, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { FIRST_SUB } from "../../support/convex/lineup.harness";
import { availabilityIs, FOUR_FOUR_TWO, FREE_AGENT, holdPlayers, holdSquad, NEXT, passNextDeadline, REVERSED_BENCH, sent, squadMoves, STARTERS, playOnlyIn, STARTER_POSITIONS } from "../../support/convex/lineupSquad.harness";
import { expectRefused, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";
import { keptAtDeadline } from "../../../convex/stars/deadlineStars";
import { autoTeamFailedLog } from "../../../convex/lineup/autoTeam";
import { fileLetter } from "../../../convex/mail/letters";

// Letters filed as they are, but a test can make one throw.
vi.mock("../../../convex/mail/letters", async (actual) => {
  const letters = await actual<typeof import("../../../convex/mail/letters")>();
  return { ...letters, fileLetter: vi.fn(letters.fileLetter) };
});

// The auto team (spec/09, The auto team; #1207): at each deadline it keeps the team's last lineup
// and brings the first bench player who fits on for a starter who is out, never one who is only
// doubtful. A person's switch stays on until switched off or the gameweek its manager named; an
// illegal lineup switches it on for its gameweek alone; a team with no manager is on it until
// handed on. Switching it files a letter (spec/16).

/** The 4-4-2's midfielders, each of whom the first bench player, a CM, can stand in for. */
const [OUT_MIDFIELDER, DOUBTFUL_MIDFIELDER] = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "midfield").map(({ playerCode }) => playerCode);

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
let bobsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam, bobsTeam] } = await freshLeague({ managers: [ANN, BOB], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...FOUR_FOUR_TWO.starters], bench: [...FOUR_FOUR_TWO.bench] } });
});

const setAvailability = (code: number, availability: Availability) => availabilityIs(t, code, availability);

const switches = async (by: string, on: boolean, endsAfter?: number) =>
  (await actingAs(t, by)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on, ...(endsAfter === undefined ? {} : { endsAfter }) });

/** Runs the jobs due now, the auto team's among them, and none set for a later deadline. */
const runDue = async () => {
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();
};
/** Past gameweek NEXT's deadline, with the auto team run. */
const passDeadline = async () => {
  await passNextDeadline(t);
  await runDue();
};
/** Past the deadline of the gameweek after the last one passed. */
const passWeekOn = async () => {
  vi.advanceTimersByTime(WEEK_MS);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await runDue();
};

const startersIn = async (gameweek: number) => (await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek))).starters.map(({ playerCode }) => playerCode);
const benchIn = async (gameweek: number) => (await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek))).bench;
const switchOf = () => t.run(async (ctx) => (await ctx.db.get("teams", annsTeam))!.autoTeam ?? null);
const subjectsTo = async (email: string) => (await lettersTo(t, email)).map((letter) => letter.subject);
/** The commissioner releases Ann's starter and her saved lineup is put back as it stood, still naming
 *  him: a slot left empty that a sub can fill. A release hands the slot on itself (`S05.92`), so
 *  only a lineup a squad change never mended is a man short like this. */
const releasedUnmended = async (playerCode: number) => {
  const rowsOf = (ctx: Parameters<Parameters<typeof t.run>[0]>[0]) =>
    ctx.db.query("lineups").withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", annsTeam)).collect();
  const before = await t.run(rowsOf);
  await (await squadMoves(t, leagueId, COMMISSIONER)).release(playerCode);
  await t.run(async (ctx) => {
    for (const { _id } of await rowsOf(ctx)) await ctx.db.delete("lineups", _id);
    for (const { _id, _creationTime, ...row } of before) await ctx.db.insert("lineups", row);
  });
};

describe("switched on by a person", () => {
  test("an out starter is swapped for the first bench player who fits, and a doubtful one is kept", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await setAvailability(DOUBTFUL_MIDFIELDER, "doubtful");
    await passDeadline();

    const starters = await startersIn(NEXT);
    expect(starters).not.toContain(OUT_MIDFIELDER);
    expect(starters).toContain(FIRST_SUB);
    expect(starters).toContain(DOUBTFUL_MIDFIELDER);
    // He takes the out starter's place on the bench: no one is dropped or added.
    expect(await benchIn(NEXT)).toEqual(FOUR_FOUR_TWO.bench.map((code) => (code === FIRST_SUB ? OUT_MIDFIELDER : code)));
    expect(await switchOf()).toEqual({ by: ANN });
  });

  test("S05.88 the eleven the manager left is held beside the one Away mode picked, for Tactics to say who changed", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    const row = await t.run((ctx) => rowInForce(ctx, leagueId, annsTeam, NEXT));
    expect(row!.starters.map(({ playerCode }) => playerCode)).not.toContain(OUT_MIDFIELDER);
    expect(managersElevenOf(row!)).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => playerCode));
  });

  test("it stays on: a starter out at the next deadline is swapped too", async () => {
    await switches(COMMISSIONER, true);
    await passDeadline();
    await setAvailability(DOUBTFUL_MIDFIELDER, "out");
    await passWeekOn();
    expect(await startersIn(NEXT + 1)).not.toContain(DOUBTFUL_MIDFIELDER);
  });

  test("S09.16 a man swapped out goes back in his slot once he is fit, and the team is as its manager left it, still away", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    expect(await startersIn(NEXT)).not.toContain(OUT_MIDFIELDER);

    // Still out a gameweek on, then fit.
    await passWeekOn();
    expect(await startersIn(NEXT + 1)).not.toContain(OUT_MIDFIELDER);
    await setAvailability(OUT_MIDFIELDER, "available");
    await passWeekOn();
    const lineup = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT + 2));
    expect(lineup.starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }))).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane })));
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench);
    expect(await switchOf()).toEqual({ by: ANN });
  });

  test("S09.16 with him fit and another out, only the other is swapped, from the lineup its manager left", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    await setAvailability(OUT_MIDFIELDER, "available");
    await setAvailability(DOUBTFUL_MIDFIELDER, "out");
    await passWeekOn();

    expect(await startersIn(NEXT + 1)).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => (playerCode === DOUBTFUL_MIDFIELDER ? FIRST_SUB : playerCode)));
    expect(await benchIn(NEXT + 1)).toEqual(FOUR_FOUR_TWO.bench.map((code) => (code === FIRST_SUB ? DOUBTFUL_MIDFIELDER : code)));
  });

  test("S09.16 a lineup its manager saves while away is the one it starts from after", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    // Ann saves with him on the bench by choice: fit again, he stays there.
    const chosen = { starters: FOUR_FOUR_TWO.starters.map((starter) => (starter.playerCode === OUT_MIDFIELDER ? { ...starter, playerCode: FIRST_SUB } : starter)), bench: FOUR_FOUR_TWO.bench.map((code) => (code === FIRST_SUB ? OUT_MIDFIELDER : code)) };
    await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: chosen });
    await setAvailability(OUT_MIDFIELDER, "available");
    await passWeekOn();
    expect(await startersIn(NEXT + 1)).not.toContain(OUT_MIDFIELDER);
  });

  test("S09.16 S09.2 a man who left the squad while swapped out never comes back, and his slot goes on as it does now", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    await (await squadMoves(t, leagueId, COMMISSIONER)).release(OUT_MIDFIELDER);
    await passWeekOn();

    const starters = await startersIn(NEXT + 1);
    expect(starters).toHaveLength(FOUR_FOUR_TWO.starters.length);
    expect(starters).toContain(FIRST_SUB);
    expect(starters).not.toContain(OUT_MIDFIELDER);
  });

  test.each([
    ["signed", (ctx: MutationCtx) => lineupAfterSigning(ctx, leagueId, annsTeam, [{ signed: FREE_AGENT, dropped: OUT_MIDFIELDER }])],
    ["traded for", (ctx: MutationCtx) => lineupAfterTrade(ctx, leagueId, annsTeam, { arriving: [FREE_AGENT], departed: [OUT_MIDFIELDER] })],
  ])("S09.16 a man %s while away, for the one swapped out, starts in his slot from the next deadline", async (_, moves) => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    await holdPlayers(t, [FREE_AGENT]);
    await playOnlyIn(t, [FREE_AGENT], STARTER_POSITIONS.get(OUT_MIDFIELDER)!);
    await t.run(async (ctx) => {
      const his = (await ctx.db.query("squadPlayers").collect()).find(({ playerCode }) => playerCode === OUT_MIDFIELDER)!;
      await ctx.db.delete("squadPlayers", his._id);
      await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerCode: FREE_AGENT });
      await moves(ctx);
    });
    await passWeekOn();

    expect(await startersIn(NEXT + 1)).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => (playerCode === OUT_MIDFIELDER ? FREE_AGENT : playerCode)));
    expect(await benchIn(NEXT + 1)).toEqual(FOUR_FOUR_TWO.bench);
  });

  test("off, an out starter stays in the lineup", async () => {
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    expect(await startersIn(NEXT)).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => playerCode));
  });

  test("S09.17 a holiday ends once its gameweek is over: on through it, off from the next, with a letter then", async () => {
    await switches(ANN, true, NEXT);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    expect(await startersIn(NEXT)).not.toContain(OUT_MIDFIELDER);
    const ended = autoTeamLetters.ended(await teamNameOf(), NEXT).subject;
    expect(await switchOf()).toEqual({ by: ANN, endsAfter: NEXT });
    expect(await subjectsTo(BOB)).not.toContain(ended);

    await gameweekOver(t, NEXT);
    expect(await switchOf()).toBeNull();
    expect(await subjectsTo(BOB)).toContain(ended);

    await setAvailability(DOUBTFUL_MIDFIELDER, "out");
    await passWeekOn();
    expect(await startersIn(NEXT + 1)).toContain(DOUBTFUL_MIDFIELDER);
  });

  test("S09.17 one gameweek over never ends a holiday set to end after a later one", async () => {
    await switches(ANN, true, NEXT + 1);
    await passDeadline();
    await gameweekOver(t, NEXT);
    expect(await switchOf()).toEqual({ by: ANN, endsAfter: NEXT + 1 });
  });

  test("S09.17 with his gameweek never final, he is back for the next deadline all the same, with the letter", async () => {
    await switches(ANN, true, NEXT);
    await passDeadline();
    await setAvailability(OUT_MIDFIELDER, "out");
    await passWeekOn();
    expect(await startersIn(NEXT + 1)).toContain(OUT_MIDFIELDER);
    expect(await switchOf()).toBeNull();
    expect(await subjectsTo(BOB)).toContain(autoTeamLetters.ended(await teamNameOf(), NEXT).subject);
  });

  test("switching it on and off files a letter to the whole league", async () => {
    // Told in the day's one letter (S16.18), with who joined.
    const name = await teamNameOf();
    const toldBob = async () => (await lettersTo(t, BOB)).map(({ body }) => body);
    await switches(ANN, true, NEXT + 2);
    expect(await toldBob()).toContainEqual(expect.stringContaining(`In Away mode: ${displayNameOf(ANN)} (${name}, until after gameweek ${NEXT + 2}).`)); // one-home-ok: pins the exact words a manager reads
    await switches(COMMISSIONER, false);
    expect(await toldBob()).toContainEqual(expect.stringContaining(`Out of Away mode: ${displayNameOf(ANN)} (${name}).`)); // one-home-ok: pins the exact words a manager reads
    expect(await toldBob()).not.toContainEqual(expect.stringContaining("In Away mode")); // one-home-ok: pins the exact words a manager reads
  });

  test("a switch told alone says until when, and what Away mode does", () => {
    const { subject, body } = autoTeamSwitchedWords({ kind: "autoTeamSwitched", teamId: annsTeam, teamName: "Rovers", on: true, endsAfter: NEXT + 2 }, ANN);
    expect(subject).toBe("Rovers is in Away mode"); // one-home-ok: pins the exact words a manager reads
    expect(body).toContain(`until after gameweek ${NEXT + 2}`);
    // "Starter" is American, so on screen it's the XI (SPEC.md Glossary, Craig, 18 Nov 2026; #3333).
    expect(body).toContain("swaps anyone in the XI who is out for the first bench player who fits"); // one-home-ok: pins the exact words a manager reads
  });

  test("the stars at the deadline are kept only after it sets the lineup, from the bench it set (#2041)", async () => {
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    const starsAskedFor = async () => (await pendingJobs(t, internal.stars.deadlineStars.storeLeague)).filter((job) => job.args[0].gameweek === NEXT);
    await passNextDeadline(t);
    // Asked for by the auto team's job alone, never beside it at the same instant.
    expect(await starsAskedFor()).toHaveLength(0);

    await runDue();
    expect(await starsAskedFor()).toHaveLength(1);
    await runDue();

    const keptBench = await t.run(async (ctx) => [...(await keptAtDeadline(ctx, leagueId, NEXT, annsTeam)).get(annsTeam)!.stars.keys()]);
    expect(keptBench).toEqual(await benchIn(NEXT));
    expect(keptBench).toContain(OUT_MIDFIELDER);
  });
});

// spec/13, Gameweeks: an unticked gameweek's "lineups don't matter", and they are locked through it.
describe("a gameweek the league doesn't play", () => {
  const untick = (gameweek: number) => t.run((ctx) => ctx.db.patch("leagues", leagueId, { unusedGameweeks: [gameweek] }));

  test("sets no lineup, and the next one it plays is set as ever", async () => {
    await untick(NEXT);
    await switches(ANN, true);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    expect(await startersIn(NEXT)).toContain(OUT_MIDFIELDER);

    await passWeekOn();
    expect(await startersIn(NEXT + 1)).not.toContain(OUT_MIDFIELDER);
  });

  test("mends no illegal lineup, and tells nobody it did", async () => {
    await untick(NEXT);
    await releasedUnmended(OUT_MIDFIELDER);
    await passDeadline();
    expect(await startersIn(NEXT)).toHaveLength(10);
    expect(await subjectsTo(ANN)).not.toContain(autoTeamLetters.fixed(await teamNameOf(), NEXT).subject);
  });

  test("a holiday that ends after it still ends, with its letter", async () => {
    await switches(ANN, true, NEXT);
    await untick(NEXT);
    await passDeadline();
    await gameweekOver(t, NEXT);
    expect(await switchOf()).toBeNull();
    expect(await subjectsTo(BOB)).toContain(autoTeamLetters.ended(await teamNameOf(), NEXT).subject);
  });
});

test("in a league being deleted, which its managers can't see, the lineup is set and the holiday ends, but nobody is told", async () => {
  await switches(ANN, true, NEXT);
  await (await squadMoves(t, leagueId, COMMISSIONER)).release(OUT_MIDFIELDER);
  // Deleted half a day before the kickoff, so the deadline passes before it is gone for good.
  vi.advanceTimersByTime(KICKS_OFF_IN - DAY_MS / 2);
  const before = await subjectsTo(BOB);
  await deletes(t, COMMISSIONER, leagueId);
  vi.advanceTimersByTime(DAY_MS / 2);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await runDue();

  expect(await startersIn(NEXT)).toContain(FIRST_SUB);
  await gameweekOver(t, NEXT);
  expect(await switchOf()).toBeNull();
  expect(await subjectsTo(BOB)).toEqual(before);
});

describe("who may switch it", () => {
  test("another manager may not", async () => {
    await expectRefused(switches(BOB, true), autoTeamRefusals.notYours);
  });

  test("only the team's own manager names a gameweek it ends after", async () => {
    await expectRefused(switches(COMMISSIONER, true, NEXT), autoTeamRefusals.endsAfterOnlyManager);
  });

  test("the gameweek it ends after is one not yet begun", async () => {
    await expectRefused(switches(ANN, true, NEXT - 1), autoTeamRefusals.endsAfterOutOfRange(NEXT, PL_GAMEWEEKS));
  });

  test("in a league that ends early, or unticked a gameweek, it ends after one the league plays (#1561)", async () => {
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { unusedGameweeks: [NEXT + 1, 31, 32, 33, 34, 35, 36, 37, 38] }));
    const outOfRange = autoTeamRefusals.endsAfterOutOfRange(NEXT, 30);
    await expectRefused(switches(ANN, true, 31), outOfRange);
    await expectRefused(switches(ANN, true, NEXT + 1), outOfRange);
    await switches(ANN, true, 30);
    expect(await switchOf()).toEqual({ by: ANN, endsAfter: 30 });
  });

  test("its manager reads it on My team: off, then on until the gameweek named", async () => {
    // With the gameweeks it may end after: those the league plays (#1561).
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { unusedGameweeks: [NEXT + 1, 37, 38] }));
    const endGameweeks = seasonGameweeks(PL_GAMEWEEKS).filter((gameweek) => gameweek >= NEXT && gameweek !== NEXT + 1 && gameweek <= 36);
    const read = async () => (await actingAs(t, ANN)).query(api.lineup.autoTeam.ofMyTeam, { leagueId });
    expect(await read()).toEqual({ teamId: annsTeam, on: false, endsAfter: null, endGameweeks });
    await switches(ANN, true, NEXT + 2);
    expect(await read()).toEqual({ teamId: annsTeam, on: true, endsAfter: NEXT + 2, endGameweeks });
  });

  test("it can't be switched on twice, nor off while off", async () => {
    await expectRefused(switches(ANN, false), autoTeamRefusals.alreadyOff);
    await switches(ANN, true);
    await expectRefused(switches(ADMIN, true), autoTeamRefusals.alreadyOn);
  });
});

describe("an illegal lineup", () => {
  test("switches it on for that gameweek alone: the gap filled, a letter filed, and off again after", async () => {
    // A starter gone with his slot left empty: ten starters can't stand.
    await releasedUnmended(OUT_MIDFIELDER);
    await passDeadline();

    const starters = await startersIn(NEXT);
    expect(starters).toHaveLength(11);
    expect(starters).toContain(FIRST_SUB);
    expect(await switchOf()).toBeNull();
    expect(await subjectsTo(ANN)).toContain(autoTeamLetters.fixed(await teamNameOf(), NEXT).subject);

    await setAvailability(DOUBTFUL_MIDFIELDER, "out");
    await passWeekOn();
    expect(await startersIn(NEXT + 1)).toContain(DOUBTFUL_MIDFIELDER);
  });

  test("a slot no bench player fits is left empty, and the rest of the lineup stays (#1437, S09.2)", async () => {
    // The bench holds no keeper, so no one can come on for the keeper released.
    const error = silenceConsoleError();
    const keeper = FOUR_FOUR_TWO.starters.find(({ area }) => area === "goalkeeper")!.playerCode;
    await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(REVERSED_BENCH) });
    await (await squadMoves(t, leagueId, COMMISSIONER)).release(keeper);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();

    expect(error).not.toHaveBeenCalled();
    // The out midfielder swaps with the first on her bench, as an auto-sub comes on; nothing is picked again.
    const [firstOnBench] = REVERSED_BENCH.bench;
    expect(await startersIn(NEXT)).toEqual(STARTERS.filter((code) => code !== keeper).map((code) => (code === OUT_MIDFIELDER ? firstOnBench : code)));
    expect(await benchIn(NEXT)).toEqual(REVERSED_BENCH.bench.map((code) => (code === firstOnBench ? OUT_MIDFIELDER : code)));
  });

  test("a letter that fails after the lineup is set is logged as part-way, the new lineup kept, and the other teams carry on (#1760)", async () => {
    const error = silenceConsoleError();
    const LETTER_FAILED = "the letter can't be filed";
    const name = await teamNameOf();
    const filed = vi.mocked(fileLetter);
    const real = filed.getMockImplementation()!;
    filed.mockImplementation(async (ctx, league, kind, to, letter, by) => {
      if (typeof letter !== "function" && letter.subject === autoTeamLetters.fixed(name, NEXT).subject) throw new Error(LETTER_FAILED);
      return real(ctx, league, kind, to, letter, by);
    });
    try {
      // Bob's holiday ended with the gameweek before: his step, run after or before Ann's, still switches it off.
      await t.run((ctx) => ctx.db.patch("teams", bobsTeam, { autoTeam: { by: BOB, endsAfter: NEXT - 1 } }));
      await releasedUnmended(OUT_MIDFIELDER);
      await passDeadline();
    } finally {
      filed.mockImplementation(real);
    }

    // The log says what is true: the step stopped part-way, so its lineup is the new one.
    expect(error).toHaveBeenCalledWith(`${autoTeamFailedLog(name, annsTeam, NEXT)}: ${LETTER_FAILED}`);
    const starters = await startersIn(NEXT);
    expect(starters).toHaveLength(11);
    expect(starters).toContain(FIRST_SUB);
    expect(await subjectsTo(ANN)).not.toContain(autoTeamLetters.fixed(name, NEXT).subject);

    expect(await t.run(async (ctx) => (await ctx.db.get("teams", bobsTeam))!.autoTeam ?? null)).toBeNull();
    expect(await subjectsTo(ANN)).toContain(autoTeamLetters.ended(await teamName(t, bobsTeam), NEXT - 1).subject);
  });
});

// S13.3: the gone manager's lineup stays, and the auto team keeps it legal until the team is handed on.
describe("a team with no manager", () => {
  test("is on it until handed on, and handing it on switches it off", async () => {
    await switches(ANN, true);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await expectRefused(switches(COMMISSIONER, false), autoTeamRefusals.noManager);
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    expect(await startersIn(NEXT)).not.toContain(OUT_MIDFIELDER);

    await addManager(t, leagueId, "new@example.com", annsTeam);
    expect(await switchOf()).toBeNull();
  });

  test("never switched on, it is still on", async () => {
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    await setAvailability(OUT_MIDFIELDER, "out");
    await passDeadline();
    expect(await startersIn(NEXT)).not.toContain(OUT_MIDFIELDER);
  });
});

const teamNameOf = () => teamName(t, annsTeam);

describe("the team's instructions", () => {
  test("carry on into the lineup the auto team saves for a later gameweek: it only touches the lineup", async () => {
    const instructions = { attacking: "shootOnSight", defensive: "pressHigh" };
    await t.run(async (ctx) => {
      const saved = (await ctx.db.query("lineups").withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", annsTeam).eq("fromGameweek", NEXT)).unique())!;
      await ctx.db.patch("lineups", saved._id, { instructions });
    });
    await switches(ANN, true);
    await passDeadline();
    await setAvailability(OUT_MIDFIELDER, "out");
    await passWeekOn();

    expect(await startersIn(NEXT + 1)).not.toContain(OUT_MIDFIELDER);
    const rows = await t.run((ctx) => ctx.db.query("lineups").withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", annsTeam).gte("fromGameweek", NEXT)).collect());
    expect(rows.map(({ fromGameweek, instructions: kept }) => ({ fromGameweek, kept }))).toEqual([
      { fromGameweek: NEXT, kept: instructions },
      { fromGameweek: NEXT + 1, kept: instructions },
    ]);
  });
});
