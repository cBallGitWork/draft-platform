import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { HOUR_MS } from "../../../convex/shared/time";
import { actingAs, ANN, BOB, CAT, COMMISSIONER } from "../../support/convex/leagues.harness";
import { passNextDeadline, STARTERS } from "../../support/convex/lineupSquad.harness";
import { NEXT } from "../../support/convex/waivers.harness";
import { tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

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
