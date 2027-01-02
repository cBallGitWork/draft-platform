import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { LETTERS_SHOWN } from "../../../convex/mail/mailLimits";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { draftStarted, LIVE_DRAFT_ROUNDS } from "../../support/convex/draft.harness";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { holdGameweeks, setUsed } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, ANN, BOB, CAT, COMMISSIONER, DAN, freshLeague, teamName } from "../../support/convex/leagues.harness";
import { breakHistory, FOUR_FOUR_TWO, holdSquad, leavesLeague, passNextDeadline, STARTERS } from "../../support/convex/lineupSquad.harness";
import { NEXT } from "../../support/convex/waivers.harness";
import { tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { ADMIN, fakeResend } from "../../support/convex/signIn.harness";
import { elapse, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";

// The deadline letter (spec/16 S16.4, S16.5, S16.8, S16.9, S16.14, S16.15; Craig, 10 Dec 2026, on #2971): filed a
// day before the deadline to every manager with a team, every gameweek; in Needs you only while
// the lineup needs something and the deadline is to come; once it passes, "locked", with no
// countdown and the lineup as it locked.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

const mailOf = async (email: string) => (await actingAs(w.t, email)).query(api.mail.mail.letters, { leagueId: w.leagueId });
const deadlineLettersOf = async (email: string) => (await mailOf(email)).filter((letter) => letter.kind === "deadline");
const fileLeague = () => w.t.mutation(internal.mail.deadlineLetter.fileLeague, { leagueId: w.leagueId });

test("S16.5 S16.14: the deadline letter is filed a day before the deadline, once, to each manager with a team (#2971)", async () => {
  await fileLeague();
  expect(await deadlineLettersOf(ANN)).toEqual([]);

  await w.deadlineLettersDue();
  vi.setSystemTime(Date.now() + HOUR_MS);
  await fileLeague();

  for (const manager of [ANN, BOB, CAT]) expect(await deadlineLettersOf(manager)).toHaveLength(1);
  expect(await deadlineLettersOf(COMMISSIONER)).toEqual([]);
  const [letter] = await deadlineLettersOf(ANN);
  expect(letter.subject).toMatch(new RegExp(`^GW${NEXT} locks `));
  expect(letter.body).toBe("Lineup set.");
  expect(letter.link).toEqual({ to: "tactics" });
  expect(letter.sender).toEqual({ by: "league" });
  expect(letter.locks).not.toBeNull();
});

test("S16.4 S16.9: with nobody in his eleven, the letter says so and needs him (#2971)", async () => {
  await w.deadlineLettersDue();

  const [letter] = await deadlineLettersOf(BOB);
  expect(letter.body).toBe("No lineup set yet."); // one-home-ok: the test pins what the letter says
  expect(letter.needsYou).toBe(true);
});

test("S16.9: a starter gone from the football data counts as an empty slot, and the letter needs him (#3380)", async () => {
  await w.deadlineLettersDue();
  await w.t.run(async (ctx) => {
    const gone = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", STARTERS[0])).unique())!;
    await ctx.db.delete("players", gone._id);
  });

  const [letter] = await deadlineLettersOf(ANN);
  expect(letter.body).toBe("Lineup set, 1 empty slot in your eleven."); // one-home-ok: the test pins what the letter says
  expect(letter.needsYou).toBe(true);
});

test("S12.4 S16.9: a starter who has left the Premier League counts as out, and the letter needs him (#4402)", async () => {
  await leavesLeague(w.t, STARTERS[0]);
  await w.deadlineLettersDue();

  const [letter] = await deadlineLettersOf(ANN);
  expect(letter.body).toBe("Lineup set, 1 out in your eleven."); // one-home-ok: the test pins what the letter says
  expect(letter.needsYou).toBe(true);
});

test("S16.8: a manager who leaves before the deadline is no longer needed: his letter stays in All, with no countdown", async () => {
  await w.deadlineLettersDue();
  expect((await deadlineLettersOf(BOB))[0]).toMatchObject({ needsYou: true, locks: expect.any(Number) });

  await (await actingAs(w.t, BOB)).mutation(api.leagues.teamLeaving.leave, { leagueId: w.leagueId });

  expect(await deadlineLettersOf(BOB)).toEqual([expect.objectContaining({ needsYou: false, locks: null })]);
  // Whoever still runs his team is told as ever.
  expect((await deadlineLettersOf(CAT))[0].needsYou).toBe(true);
});

test("S16.8 S16.15: once the deadline passes it reads locked, leaves Needs you, counts down no more and keeps the lineup as it locked (#2971)", async () => {
  await w.deadlineLettersDue();
  await w.playerIs(STARTERS[0], "doubtful");
  expect((await deadlineLettersOf(ANN))[0].needsYou).toBe(true);

  await passNextDeadline(w.t);
  await w.t.mutation(internal.mail.deadlineLetter.keepStood, { leagueId: w.leagueId, gameweek: NEXT });
  await w.playerIs(STARTERS[1], "out");

  const [letter] = await deadlineLettersOf(ANN);
  expect(letter.subject).toMatch(new RegExp(`^GW${NEXT} locked `));
  expect(letter.body).toBe("Lineup set, 1 doubt in your eleven.");
  expect(letter.needsYou).toBe(false);
  expect(letter.locks).toBeNull();
});

test("S16.15: the locked letter tells the lineup Away mode locked, kept only once it has set it (#2041)", async () => {
  // The bench's first man is a CM, so he comes on for a midfielder.
  const out = FOUR_FOUR_TWO.starters.find(({ area }) => area === "midfield")!.playerId;
  await (await actingAs(w.t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId: w.leagueId, teamId: w.annsTeam, on: true });
  await w.playerIs(out, "out");
  await w.deadlineLettersDue();
  await passNextDeadline(w.t);
  // Asked for by Away mode's job alone, never beside it at the same instant.
  expect((await pendingJobs(w.t, internal.mail.deadlineLetter.keepStood)).filter((job) => job.args[0].gameweek === NEXT)).toEqual([]);
  await elapse(w.t, 0);
  await elapse(w.t, 0);

  const kept = await w.t.run(async (ctx) => (await ctx.db.query("letters").collect()).find(({ to, deadline }) => to === ANN && deadline?.gameweek === NEXT)?.deadline?.stood);
  expect(kept).toEqual({ empty: 0, doubts: 0, out: 0 });
  expect((await deadlineLettersOf(ANN))[0].body).toBe("Lineup set.");
});

test("S16.15: a page of other letters to a manager since doesn't stop the league's lineups being kept as they locked", async () => {
  await w.deadlineLettersDue();
  await w.t.run(async (ctx) => {
    for (let sent = 0; sent < LETTERS_SHOWN; sent += 1) await ctx.db.insert("letters", { to: ANN, leagueId: w.leagueId, leagueName: "L", at: Date.now(), kind: "assigned", subject: "S", body: "B" });
  });
  await passNextDeadline(w.t);
  await w.t.mutation(internal.mail.deadlineLetter.keepStood, { leagueId: w.leagueId, gameweek: NEXT });
  await w.playerIs(STARTERS[1], "out");

  const letter = await w.t.run(async (ctx) => (await ctx.db.query("letters").collect()).find(({ to, kind }) => to === ANN && kind === "deadline"));
  expect(letter?.deadline?.stood).toEqual({ empty: 0, doubts: 0, out: 0 });
});

test("S16.15: a deadline moved days later after its letter was filed still has the lineup kept as it locked", async () => {
  await w.deadlineLettersDue();
  await w.t.run(async (ctx) => {
    const match = (await ctx.db.query("fixtures").collect()).find(({ gameweek }) => gameweek === NEXT)!;
    await ctx.db.patch("fixtures", match._id, { kickoff: match.kickoff! + 3 * DAY_MS });
  });
  await elapse(w.t, 3 * DAY_MS);
  await passNextDeadline(w.t);
  await w.t.mutation(internal.mail.deadlineLetter.keepStood, { leagueId: w.leagueId, gameweek: NEXT });
  await w.playerIs(STARTERS[1], "out");

  expect((await deadlineLettersOf(ANN))[0].body).toBe("Lineup set.");
});

test("S16.15 S15.15: a team whose squad history is broken doesn't stop the others' lineups being kept as they locked, and the admin is emailed which (#2874)", async () => {
  silenceConsoleError();
  await w.deadlineLettersDue();
  await passNextDeadline(w.t);
  const bobsName = await teamName(w.t, w.bobsTeam);
  await breakHistory(w.t, w.leagueId, w.bobsTeam);
  await w.t.mutation(internal.mail.deadlineLetter.keepStood, { leagueId: w.leagueId, gameweek: NEXT });

  const filed = await w.t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter(({ deadline }) => deadline?.gameweek === NEXT));
  const keptFor = filed.filter(({ deadline }) => deadline!.stood !== undefined).map(({ to }) => to);
  expect(keptFor.sort()).toEqual([ANN, CAT].sort());
  const sent = fakeResend();
  await elapse(w.t, 0);
  const emails = sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED.deadlineLetters));
  expect(emails).toHaveLength(1);
  expect(emails[0].text).toContain(`Gameweek ${NEXT}, ${bobsName}: League event`);
});

test("S16.15: a manager whose team's squad history is broken still opens Mail after a deadline, his deadline letter without its lineup line", async () => {
  const logged = silenceConsoleError();
  await w.deadlineLettersDue();
  await passNextDeadline(w.t);
  await w.t.run((ctx) => ctx.db.insert("letters", { to: BOB, leagueId: w.leagueId, leagueName: "L", at: Date.now(), kind: "assigned", subject: "S", body: "B" }));
  await breakHistory(w.t, w.leagueId, w.bobsTeam);

  expect(await mailOf(BOB)).toContainEqual(expect.objectContaining({ subject: "S", body: "B" }));
  const [letter] = await deadlineLettersOf(BOB);
  expect(letter.subject).toMatch(new RegExp(`^GW${NEXT} locked `));
  expect(letter).toMatchObject({ body: "", needsYou: false, locks: null, link: { to: "tactics" } });
  expect((await (await actingAs(w.t, BOB)).query(api.mail.mail.latest, { leagueId: w.leagueId }))!.letters).toContainEqual(letter);
  expect(logged).toHaveBeenCalledWith(expect.stringContaining("League event"));
});

test("a fault in Mail's deadline letter that isn't a broken squad history is never hidden", async () => {
  await w.deadlineLettersDue();
  await passNextDeadline(w.t);
  await w.t.run(async (ctx) => {
    const { _id, _creationTime, ...starter } = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", STARTERS[0])).unique())!;
    await ctx.db.insert("players", starter);
  });

  await expect(mailOf(ANN)).rejects.toThrow("unique");
});

test("S16.14: a league that drafts inside the 24 hours before a deadline gets its letters once the draft is over", async () => {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT, kicksOffIn: DAY_MS }) });
  const letters = async () => (await (await actingAs(t, ANN)).query(api.mail.mail.letters, { leagueId })).filter(({ kind }) => kind === "deadline");
  const due = () => t.mutation(internal.mail.deadlineLetter.fileLeague, { leagueId });
  await due();
  expect(await letters()).toEqual([]);

  // Mid-draft, with a pick made, there is no eleven to tell of yet.
  await draftStarted(t, leagueId, [annsTeam], LIVE_DRAFT_ROUNDS);
  await holdSquad(t, leagueId, annsTeam, STARTERS.slice(0, 1));
  await due();
  expect(await letters()).toEqual([]);

  await holdSquad(t, leagueId, annsTeam, STARTERS.slice(1));
  await t.run(async (ctx) => {
    const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!;
    await ctx.db.patch("drafts", draft._id, { started: { ...draft.started!, rounds: 0 } });
  });
  await due();
  await due();
  expect(await letters()).toHaveLength(1);
});

const DOESNT_COUNT = "Signings shut at the deadline, but the gameweek scores nothing."; // one-home-ok: the test pins what the letter says

test("S16.26: an unticked gameweek's letter says signings shut and it scores nothing, and never needs him, though his lineup is empty", async () => {
  await setUsed(w.t, w.leagueId, NEXT, false);
  await w.deadlineLettersDue();

  for (const manager of [ANN, BOB]) {
    const letters = await deadlineLettersOf(manager);
    expect(letters).toEqual([expect.objectContaining({ body: DOESNT_COUNT, needsYou: false, locks: expect.any(Number) })]);
    expect(letters[0].subject).toMatch(new RegExp(`^GW${NEXT} locks `));
  }

  await passNextDeadline(w.t);
  await w.t.mutation(internal.mail.deadlineLetter.keepStood, { leagueId: w.leagueId, gameweek: NEXT });
  const [locked] = await deadlineLettersOf(BOB);
  expect(locked.subject).toMatch(new RegExp(`^GW${NEXT} locked `));
  expect(locked).toMatchObject({ body: DOESNT_COUNT, needsYou: false, locks: null });
});

test("S16.26: a gameweek unticked, or ticked again, once its letter has gone changes what it says", async () => {
  await w.deadlineLettersDue();
  expect((await deadlineLettersOf(BOB))[0].needsYou).toBe(true);

  await setUsed(w.t, w.leagueId, NEXT, false);
  expect((await deadlineLettersOf(BOB))[0]).toMatchObject({ body: DOESNT_COUNT, needsYou: false });

  await setUsed(w.t, w.leagueId, NEXT, true);
  expect((await deadlineLettersOf(BOB))[0].needsYou).toBe(true);
});

test("S16.26: a league that has played its last gameweek gets no letter for one after it", async () => {
  const unusedGameweeks = Array.from({ length: PL_GAMEWEEKS - NEXT + 1 }, (_, index) => NEXT + index);
  await w.t.run((ctx) => ctx.db.patch("leagues", w.leagueId, { unusedGameweeks }));
  await w.deadlineLettersDue();

  expect(await deadlineLettersOf(ANN)).toEqual([]);
});

const bobsTeamTakenOver = async () => {
  await (await actingAs(w.t, BOB)).mutation(api.leagues.teamLeaving.leave, { leagueId: w.leagueId });
  await addManager(w.t, w.leagueId, DAN, w.bobsTeam);
};

test("S16.14 S16.9: a manager who takes a team over after the league's letters have gone, before the deadline, gets one, in Needs you for its empty slot (#4355)", async () => {
  await w.deadlineLettersDue();
  await bobsTeamTakenOver();
  await fileLeague();

  const letters = await deadlineLettersOf(DAN);
  expect(letters).toEqual([expect.objectContaining({ needsYou: true, locks: expect.any(Number) })]);
  expect(letters[0].subject).toMatch(new RegExp(`^GW${NEXT} locks `));
});

test("S16.14: a manager who takes a team over before the letters go gets one, not two (#4355)", async () => {
  await bobsTeamTakenOver();
  await w.deadlineLettersDue();
  await fileLeague();

  expect(await deadlineLettersOf(DAN)).toHaveLength(1);
});

test("S16.14: a manager who takes a team over after its deadline has passed gets no letter for it (#4355)", async () => {
  await w.deadlineLettersDue();
  await passNextDeadline(w.t);
  await bobsTeamTakenOver();

  expect(await deadlineLettersOf(DAN)).toEqual([]);
});

test("S16.15: a team whose manager changed after its letter went has the new manager's letter read locked once the deadline passes (#4355)", async () => {
  await w.deadlineLettersDue();
  await bobsTeamTakenOver();
  await passNextDeadline(w.t);
  await w.t.mutation(internal.mail.deadlineLetter.keepStood, { leagueId: w.leagueId, gameweek: NEXT });

  const [letter] = await deadlineLettersOf(DAN);
  expect(letter.subject).toMatch(new RegExp(`^GW${NEXT} locked `));
  expect(letter.locks).toBeNull();
  expect(letter.needsYou).toBe(false);
});
