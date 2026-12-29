import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { wholeLeague } from "../../../convex/mail/letters";
import { ranEarlyLetter } from "../../../convex/mail/waiverLetterWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, MINUTE_MS } from "../../../convex/shared/time";
import { runNowRefusals } from "../../../convex/waivers/waiverRunNow";
import { passNextDeadline } from "../../support/convex/lineupSquad.harness";
import { actingAs, BOB, CAT, COMMISSIONER } from "../../support/convex/leagues.harness";
import { NEXT, noDraft, PALMER, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// Run waivers now (spec/08 `S08.31`; Craig's answers on #2865): the commissioner runs the league's
// claims at once; it counts as the first run after the gameweek, so free agency opens, and the
// scheduled runs still happen for players still on waivers. Refused in the lock and before the
// draft is over.

let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
});

const runNow = async (email = COMMISSIONER) => (await actingAs(w.t, email)).mutation(api.waivers.waiverRunNow.runNow, { leagueId: w.leagueId });
const waiverOrder = () => w.t.run((ctx) => ctx.db.query("waiverOrders").unique());

test("S08.31 a run made now decides the claims whose 24 hours are up, opens free agency and leaves the rest to the next run", async () => {
  await w.onWaivers([SAKA]);
  await w.onWaivers([PALMER], Date.now() + DAY_MS);
  await w.claim(BOB, SAKA);
  await w.claim(CAT, PALMER);

  await runNow();

  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  expect(await w.stateOf(PALMER)).toMatchObject({ kind: "onWaivers" });
  expect(await w.pending(CAT)).toHaveLength(1);
  // The run's moment is when it was made, so the free agent window opens (runsAhead.ts's `windowOpenAt`).
  expect((await waiverOrder())?.madeAt).toBe(Date.now());

  // A run time later still runs, for the player still on waivers.
  vi.setSystemTime(Date.now() + DAY_MS + MINUTE_MS);
  await w.t.mutation(internal.waivers.waiverRun.run, { leagueId: w.leagueId, at: Date.now() });
  expect(await w.stateOf(PALMER)).toMatchObject({ kind: "owned", teamId: w.catsTeam });
});

const lettersAbout = (subject: string) => w.t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter((letter) => letter.subject === subject));

test("S08.40 S16.17 a run now with no claims in tells the whole league, from whoever pressed it, read by them", async () => {
  await w.onWaivers([SAKA]);

  await runNow();

  const letters = await lettersAbout(ranEarlyLetter("").subject);
  expect(letters.map(({ to }) => to).sort()).toEqual(await w.t.run(async (ctx) => [...new Set(await wholeLeague(ctx, (await ctx.db.get("leagues", w.leagueId))!))].sort()));
  expect(letters[0]).toMatchObject({ kind: "waivers", sender: { runner: COMMISSIONER, part: "commissioner" } });
  expect(letters.filter(({ readAt }) => readAt !== undefined).map(({ to }) => to)).toEqual([COMMISSIONER]);
});

test("S08.40 a run now whose only bid is on a player still inside his 24 hours tells the league it ran early, never that no bids were in, and keeps the bid (#4354)", async () => {
  await w.onWaivers([PALMER], Date.now() + DAY_MS);
  await w.claim(CAT, PALMER);

  await runNow();

  const letters = await lettersAbout(ranEarlyLetter("").subject);
  expect(letters.length).toBeGreaterThan(0);
  expect(letters[0]?.body).not.toMatch(/none in/);
  expect(await w.pending(CAT)).toHaveLength(1);
});

test("S08.40 a run now with claims in sends no letter of its own, only the claims'", async () => {
  await w.onWaivers([SAKA]);
  await w.claim(BOB, SAKA);

  await runNow();

  expect(await lettersAbout(ranEarlyLetter("").subject)).toEqual([]);
});

test("S08.31 a run now is refused in the lock, naming the gameweek under way", async () => {
  await w.onWaivers([SAKA]);
  await w.claim(BOB, SAKA);
  await passNextDeadline(w.t);

  await expect(runNow()).rejects.toThrow(runNowRefusals.locked(NEXT));
  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "onWaivers" });
});

test("S08.31 a run now is refused before the draft is over", async () => {
  await noDraft(w.t, w.leagueId);
  await expect(runNow()).rejects.toThrow(runNowRefusals.notDrafted);
});

test("S08.31 a manager who doesn't run the league can't run waivers now", async () => {
  await expect(runNow(BOB)).rejects.toThrow(refusals.notRunner);
  expect(await waiverOrder()).toBeNull();
});
