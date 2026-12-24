import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { autoTeamSwitchedWords } from "../../../convex/lineup/autoTeamWords";
import { rowOnEmail } from "../../../convex/signIn/emailMove";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { ukMoment, ukDayOf } from "../../../convex/shared/ukDays";
import { actingAs, addManagers, adminCreatesLeague, ANN, BOB, CAT, COMMISSIONER, freshLeague, TEAM_1, TEAM_2, TEAM_3, TEST_LEAGUE_TEAMS, type TestConvex } from "../../support/convex/leagues.harness";

// The day's one letter for who joined and whose Away mode changed (spec/16 S16.18).

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
  // Noon in the UK, so nothing below crosses midnight unless it means to.
  vi.setSystemTime(ukMoment(ukDayOf(Date.now()) + DAY_MS, 12, 0));
});

const later = (ms = MINUTE_MS) => vi.advanceTimersByTime(ms);
const dailyTo = (email: string) =>
  t.run(async (ctx) => (await ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", email)).collect()).filter((letter) => letter.daily !== undefined));
const switches = async (email: string, teamId: Id<"teams">, on: boolean) => {
  later();
  await (await actingAs(t, email)).mutation(api.lineup.autoTeam.set, { leagueId, teamId, on });
};
const joins = async (email: string) => {
  later();
  const [teamId] = await addManagers(t, leagueId, [email]);
  return teamId;
};
const opens = async (email: string, letterId: Id<"letters">) => (await actingAs(t, email)).mutation(api.mail.mail.open, { letterId });

describe("S16.18: who joined and whose Away mode changed is one letter a day", () => {
  test("the first reads as its own letter, and each later one joins it, back at the top and unread", async () => {
    await joins(ANN);
    const [first] = await dailyTo(ANN);
    expect(first.subject).toBe(`${displayNameOf(ANN)} joined as manager of ${TEAM_1}`); // one-home-ok: pins the exact words a manager reads
    await opens(ANN, first._id);

    await joins(BOB);
    await joins(CAT);
    const letters = await dailyTo(ANN);
    expect(letters).toHaveLength(1);
    expect(letters[0]).toMatchObject({
      _id: first._id,
      subject: "3 managers joined",
      body: `Joined: ${displayNameOf(ANN)} (${TEAM_1}), ${displayNameOf(BOB)} (${TEAM_2}) and ${displayNameOf(CAT)} (${TEAM_3}).`,
      kind: "league",
      link: { to: "table" },
      people: [ANN, BOB, CAT],
    });
    expect(letters[0].sender).toBeUndefined();
    expect(letters[0].readAt).toBeUndefined();
    expect(letters[0].at).toBeGreaterThan(first.at);
    // Who joined later is never told what came before him.
    expect((await dailyTo(CAT)).map(({ subject }) => subject)).toEqual([`${displayNameOf(CAT)} joined as manager of ${TEAM_3}`]); // one-home-ok: pins the exact words a manager reads
  });

  test("joins and Away mode share it, a team's newest switch telling over its last", async () => {
    const annsTeam = await joins(ANN);
    const bobsTeam = await joins(BOB);
    await switches(ANN, annsTeam, true);
    await switches(BOB, bobsTeam, true);
    await switches(BOB, bobsTeam, false);

    const [letter, ...others] = await dailyTo(COMMISSIONER);
    expect(others).toEqual([]);
    expect(letter.subject).toBe("New managers and Away mode"); // one-home-ok: pins the exact words a manager reads
    expect(letter.body).toBe(
      [
        `Joined: ${displayNameOf(ANN)} (${TEAM_1}) and ${displayNameOf(BOB)} (${TEAM_2}).`,
        `In Away mode: ${displayNameOf(ANN)} (${TEAM_1}).`, // one-home-ok: pins the exact words a manager reads
        `Out of Away mode: ${displayNameOf(BOB)} (${TEAM_2}).`, // one-home-ok: pins the exact words a manager reads
      ].join("\n"),
    );
  });

  test("whoever did the newest thing keeps his copy as read as it was: read, or still unread with news he hasn't seen", async () => {
    const annsTeam = await joins(ANN);
    await joins(BOB);
    await switches(ANN, annsTeam, true);
    expect((await dailyTo(ANN))[0].readAt).toBeUndefined();

    await opens(ANN, (await dailyTo(ANN))[0]._id);
    await switches(ANN, annsTeam, false);
    expect((await dailyTo(ANN))[0].readAt).toBeDefined();
    expect((await dailyTo(BOB))[0].readAt).toBeUndefined();
  });

  test("the next UK day starts a new letter, and one switch told alone reads as its own", async () => {
    const annsTeam = await joins(ANN);
    later(12 * HOUR_MS);
    await switches(ANN, annsTeam, true);
    await switches(ANN, annsTeam, false);

    const event = { kind: "autoTeamSwitched", teamId: annsTeam, teamName: TEAM_1, on: false, endsAfter: null } as const;
    const letters = await dailyTo(COMMISSIONER);
    expect(letters.map(({ subject }) => subject).sort()).toEqual([`${displayNameOf(ANN)} joined as manager of ${TEAM_1}`, autoTeamSwitchedWords(event, "").subject].sort()); // one-home-ok: pins the exact words a manager reads
    expect(letters.find(({ kind }) => kind === "lineup")).toMatchObject({ body: autoTeamSwitchedWords(event, displayNameOf(ANN)).body, link: { to: "tactics" } });
  });

  test("another league's news never joins it", async () => {
    const other = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other");
    await joins(ANN);
    await addManagers(t, other, [ANN]);
    expect((await dailyTo(ANN)).map((letter) => letter.leagueId).sort()).toEqual([leagueId, other].sort());
  });

  test("a manager's email moves inside it too, so what joins it later names him at his new one (S25.6)", async () => {
    await joins(ANN);
    const [letter] = await dailyTo(COMMISSIONER);
    const moved = rowOnEmail("letters", letter, ANN, CAT, Date.now());
    expect(moved.daily!.news.map(({ email }) => email)).toEqual([CAT]);
  });
});
