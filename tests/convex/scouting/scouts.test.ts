import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { fileLetter } from "../../../convex/mail/letters";
import { CLAUDE_RETRY_MS, CLAUDE_TRIES_MOST, tryWriting, WRITING_MODEL } from "../../../convex/outbound/claude";
import { SCOUT_TRIP_MS } from "../../../convex/scouting/scouts";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { notFiledLetter, playerLeftLetter, REPORT_SYSTEM, reportInLetter, reportPrompt, scoutRefusals, type ScoutBrief } from "../../../convex/scouting/scoutWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { GONE, UNHELD, insertDroppedPlayer } from "../../support/convex/footballRows.harness";
import { deletes } from "../../support/convex/leagueDeletion.harness";
import { ADMIN, COMMISSIONER, actingAs, freshLeague, type TestConvex, ANN, BOB } from "../../support/convex/leagues.harness";
import { fakeClaude, fakeReport, type FakeClaude } from "../../support/convex/scouts.harness";
import { BLANK, CAMEO, SCORER, STEADY, holdStarsPlayers } from "../../support/convex/stars.harness";
import { elapse, expectRefused, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";

// Both really run, but a test can have one fail: a letter that throws as the report lands, or a
// writing job that dies part-way.
vi.mock("../../../convex/mail/letters", async (actual) => {
  const letters = await actual<typeof import("../../../convex/mail/letters")>();
  return { ...letters, fileLetter: vi.fn(letters.fileLetter) };
});
vi.mock("../../../convex/outbound/claude", async (actual) => {
  const claude = await actual<typeof import("../../../convex/outbound/claude")>();
  return { ...claude, tryWriting: vi.fn(claude.tryWriting) };
});

// Scouts (#375; spec/19, Scouts and The report): each team's 3, sent to any player, each report
// written by AI 24 hours on, dated; Mail says it is in; no other team can tell.

let t: TestConvex;
let leagueId: Id<"leagues">;
let claude: FakeClaude;
let bobsTeam: Id<"teams"> | undefined;
beforeEach(async () => {
  vi.useFakeTimers();
  ({ t, leagueId, teams: [, bobsTeam] } = await freshLeague({ managers: [ANN, BOB] }));
  claude = fakeClaude();
  await holdStarsPlayers(t);
});

const as = async (email: string) => {
  const person = await actingAs(t, email);
  return {
    send: (playerId: number) => person.mutation(api.scouting.scouts.send, { leagueId, playerId }),
    mine: () => person.query(api.scouting.scouts.mine, { leagueId }),
    onPlayer: (playerId: number) => person.query(api.scouting.scouts.onPlayer, { leagueId, playerId }),
    letters: () => person.query(api.mail.mail.letters, {}),
  };
};

/** The day goes by: every scout sent now is back. */
const dayPasses = () => elapse(t, SCOUT_TRIP_MS);
const scoutLetters = async (email: string, subject: string) => (await (await as(email)).letters()).filter((letter) => letter.subject === subject);

describe("sending a scout", () => {
  test("takes a slot, and he is back 24 hours later", async () => {
    const ann = await as(ANN);
    const sentAt = Date.now();
    await ann.send(SCORER.playerId);
    expect(await ann.mine()).toEqual({ scouts: 3, out: [{ playerId: SCORER.playerId, name: "Scorer", sentAt, dueAt: sentAt + SCOUT_TRIP_MS }], reports: [], left: [] });
  });

  test("a fourth scout is refused while three are out", async () => {
    const ann = await as(ANN);
    for (const player of [SCORER, STEADY, BLANK]) await ann.send(player.playerId);
    await expectRefused(ann.send(CAMEO.playerId), scoutRefusals.allOut(3));
  });

  test("the site's number of scouts is the cap", async () => {
    await t.mutation(internal.admin.platformSettings.setSettings, { scoutsPerTeam: 1 });
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await expectRefused(ann.send(STEADY.playerId), scoutRefusals.allOut(1));
  });

  test("only one scout on a player at a time", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await expectRefused(ann.send(SCORER.playerId), scoutRefusals.alreadyOut("Scorer"));
  });

  test("a player who has left the Premier League, or isn't in it, can't be scouted", async () => {
    await t.run((ctx) => insertDroppedPlayer(ctx, GONE, Date.now()));
    const ann = await as(ANN);
    await expectRefused(ann.send(GONE.playerId), scoutRefusals.playerGone(GONE.name));
    await expectRefused(ann.send(UNHELD), refusals.noPlayer);
  });

  test("another team's player can be scouted", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: bobsTeam!, playerId: SCORER.playerId }));
    await (await as(ANN)).send(SCORER.playerId);
    expect((await (await as(ANN)).mine())?.out.map((scout) => scout.name)).toEqual(["Scorer"]);
  });

  test.each([COMMISSIONER, ADMIN])("%s, running no team, has no scouts", async (email) => {
    expect(await (await as(email)).mine()).toBeNull();
    await expectRefused((await as(email)).send(SCORER.playerId), refusals.runsNoTeam);
  });
});

describe("the report", () => {
  test("isn't there before the 24 hours are up", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await elapse(t, SCOUT_TRIP_MS - HOUR_MS);
    expect((await ann.mine())?.reports).toEqual([]);
    expect(claude.asked).toEqual([]);
  });

  test("lands after 24 hours, dated, written by AI from his figures, and the scout is free again", async () => {
    const ann = await as(ANN);
    const sentAt = Date.now();
    await ann.send(SCORER.playerId);
    await dayPasses();
    const [asked] = claude.asked;
    expect(asked).toMatchObject({ model: WRITING_MODEL, system: REPORT_SYSTEM });
    const prompt = asked!.messages[0]!.content;
    expect(prompt).toContain("Player: Scorer");
    expect(prompt).toContain("Role stars:");
    expect(prompt).toContain("Manager's formation:");
    expect(prompt).toContain("This season's matches");
    expect(prompt).toContain("Fixtures ahead:");
    expect(await ann.mine()).toEqual({
      scouts: 3,
      out: [],
      reports: [{ playerId: SCORER.playerId, name: "Scorer", sentAt, writtenAt: sentAt + SCOUT_TRIP_MS, text: fakeReport(prompt) }],
      left: [],
    });
    for (const player of [SCORER, STEADY, BLANK]) await ann.send(player.playerId);
  });

  test("Mail tells the manager it is in, and nothing more; no one else is told", async () => {
    await (await as(ANN)).send(SCORER.playerId);
    await dayPasses();
    const { subject } = reportInLetter("Scorer");
    expect(await scoutLetters(ANN, subject)).toEqual([expect.objectContaining({ ...reportInLetter("Scorer"), read: false })]);
    for (const email of [BOB, COMMISSIONER]) expect(await scoutLetters(email, subject)).toEqual([]);
  });

  test("S16.10: the letter saying it is in links to the report; one saying a scout is back with none links to Scouting (#4137)", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await dayPasses();
    const [{ writtenAt }] = (await ann.mine())!.reports;
    expect(await scoutLetters(ANN, reportInLetter("Scorer").subject)).toEqual([expect.objectContaining({ link: { to: "report", writtenAt } })]);
    await ann.send(STEADY.playerId);
    await t.run(async (ctx) => {
      const steady = (await ctx.db.query("players").collect()).find((player) => player.playerId === STEADY.playerId)!;
      await ctx.db.patch("players", steady._id, { droppedAt: Date.now() });
    });
    await dayPasses();
    expect(await scoutLetters(ANN, playerLeftLetter("Steady").subject)).toEqual([expect.objectContaining({ link: { to: "scouting" } })]);
  });

  test("sending a scout to him again writes a new one; his card lists both, newest first", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await dayPasses();
    await ann.send(SCORER.playerId);
    await dayPasses();
    const trips = await ann.onPlayer(SCORER.playerId);
    expect(trips?.map((trip) => trip.state)).toEqual(["reported", "reported"]);
    expect(trips![0]!.report!.writtenAt).toBeGreaterThan(trips![1]!.report!.writtenAt);
  });

  test("a player who leaves the Premier League while the scout is out gets no report: the scout is back, free, and Mail says so", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await t.run(async (ctx) => {
      const scorer = (await ctx.db.query("players").collect()).find((player) => player.playerId === SCORER.playerId)!;
      await ctx.db.patch("players", scorer._id, { droppedAt: Date.now() });
    });
    await dayPasses();
    expect(claude.asked).toEqual([]);
    expect(await ann.mine()).toMatchObject({ out: [], reports: [] });
    expect((await ann.onPlayer(SCORER.playerId))?.map((trip) => trip.state)).toEqual(["playerLeft"]);
    expect(await scoutLetters(ANN, playerLeftLetter("Scorer").subject)).toHaveLength(1);
  });

  test("BG-220 (spec/19 Scouts): a scout back from a player who left the Premier League is listed so, for his row to say it", async () => {
    const ann = await as(ANN);
    const sentAt = Date.now();
    await ann.send(SCORER.playerId);
    await t.run(async (ctx) => {
      const scorer = (await ctx.db.query("players").collect()).find((player) => player.playerId === SCORER.playerId)!;
      await ctx.db.patch("players", scorer._id, { droppedAt: Date.now() });
    });
    await dayPasses();
    expect((await ann.mine())?.left).toEqual([{ playerId: SCORER.playerId, name: "Scorer", sentAt }]);
  });

  test("a failed write is tried again later, the scout out meanwhile", async () => {
    silenceConsoleError();
    claude.failing = true;
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await dayPasses();
    expect((await ann.mine())?.out).toHaveLength(1);
    claude.failing = false;
    await elapse(t, CLAUDE_RETRY_MS);
    expect(await ann.mine()).toMatchObject({ out: [], reports: [{ name: "Scorer" }] });
  });
  test("after a day of failed tries the scout is back with no report, free, and Mail says so (#1437, S19.4)", async () => {
    silenceConsoleError();
    claude.failing = true;
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await dayPasses();
    for (let tries = 1; tries < CLAUDE_TRIES_MOST; tries++) await elapse(t, CLAUDE_RETRY_MS);

    expect(claude.asked).toHaveLength(CLAUDE_TRIES_MOST);
    expect(await ann.mine()).toMatchObject({ out: [], reports: [] });
    expect((await ann.onPlayer(SCORER.playerId))?.map((trip) => trip.state)).toEqual(["notFiled"]);
    expect(await scoutLetters(ANN, notFiledLetter("Scorer").subject)).toHaveLength(1);
    expect(await pendingJobs(t, internal.scouting.scoutReports.write)).toEqual([]);
  });

  test("a brief that can't be read is a failed write too: the scout stays out with the failure kept, and is tried again", async () => {
    silenceConsoleError();
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    // His club's row gone: the brief throws reading it.
    const club = await t.run(async (ctx) => {
      const player = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", SCORER.playerId)).unique())!;
      const held = (await ctx.db.query("clubs").withIndex("by_clubId", (q) => q.eq("clubId", player.clubId)).unique())!;
      await ctx.db.delete("clubs", held._id);
      const { _id, _creationTime, ...row } = held;
      return row;
    });
    await dayPasses();
    expect((await ann.mine())?.out).toHaveLength(1);
    expect((await t.run((ctx) => ctx.db.query("scouts").collect()))[0].lastFailure).toBeDefined();

    await t.run((ctx) => ctx.db.insert("clubs", club));
    await elapse(t, CLAUDE_RETRY_MS);
    expect(await ann.mine()).toMatchObject({ out: [], reports: [{ name: "Scorer" }] });
  });

  test("a report that is written but fails to land is a failed write too: the scout stays out with the failure kept, and is tried again (S19.4)", async () => {
    silenceConsoleError();
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    vi.mocked(fileLetter).mockRejectedValueOnce(new Error("the letter wasn't filed"));
    await dayPasses();
    expect(await ann.mine()).toMatchObject({ out: [{ name: "Scorer" }], reports: [] });
    expect((await t.run((ctx) => ctx.db.query("scouts").collect()))[0].lastFailure).toContain("the letter wasn't filed");

    await elapse(t, CLAUDE_RETRY_MS);
    expect(await ann.mine()).toMatchObject({ out: [], reports: [{ name: "Scorer" }] });
    expect(await scoutLetters(ANN, reportInLetter("Scorer").subject)).toHaveLength(1);
  });

  test("a writing job that dies part-way is tried again (S19.4)", async () => {
    silenceConsoleError();
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    vi.mocked(tryWriting).mockRejectedValueOnce(new Error("the job died"));
    await dayPasses();
    expect((await ann.mine())?.out).toHaveLength(1);

    await elapse(t, CLAUDE_RETRY_MS);
    expect(await ann.mine()).toMatchObject({ out: [], reports: [{ name: "Scorer" }] });
  });

  test("when every try's job dies, the scout is still back after a day with no report, free, and Mail says so (S19.4)", async () => {
    silenceConsoleError();
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    const dying = vi.mocked(tryWriting);
    const real = dying.getMockImplementation()!;
    dying.mockClear().mockRejectedValue(new Error("the job died"));
    await dayPasses();
    for (let tries = 1; tries <= CLAUDE_TRIES_MOST; tries++) await elapse(t, CLAUDE_RETRY_MS);
    dying.mockImplementation(real);

    expect(dying).toHaveBeenCalledTimes(CLAUDE_TRIES_MOST);
    expect((await ann.onPlayer(SCORER.playerId))?.map((trip) => trip.state)).toEqual(["notFiled"]);
    expect(await scoutLetters(ANN, notFiledLetter("Scorer").subject)).toHaveLength(1);
    await ann.send(SCORER.playerId);
  });

  test("a writing job that never starts still leaves the scout back within a day, free, and Mail says so (S19.4)", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    const [job] = await pendingJobs(t, internal.scouting.scoutReports.write);
    await t.run((ctx) => ctx.scheduler.cancel(job!._id));
    await dayPasses();
    await elapse(t, DAY_MS);
    expect((await ann.mine())?.out).toEqual([]);
    expect(await scoutLetters(ANN, notFiledLetter("Scorer").subject)).toHaveLength(1);
  });

  test("a report in while the league is being deleted, which its managers can't see, sends no letter", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await elapse(t, HOUR_MS);
    await deletes(t, COMMISSIONER, leagueId);
    await elapse(t, SCOUT_TRIP_MS - HOUR_MS);
    expect((await t.run((ctx) => ctx.db.query("scouts").collect()))[0].state).toBe("reported");
    expect(await scoutLetters(ANN, reportInLetter("Scorer").subject)).toEqual([]);
  });

  test("once the report is in, no later try writes or tells him again (S19.4)", async () => {
    const ann = await as(ANN);
    await ann.send(SCORER.playerId);
    await dayPasses();
    await elapse(t, CLAUDE_RETRY_MS);
    expect(claude.asked).toHaveLength(1);
    expect(await scoutLetters(ANN, reportInLetter("Scorer").subject)).toHaveLength(1);
  });
});

describe("the brief in a league that plays no stars or roles (forced: none can be yet, #1582)", () => {
  const brief: ScoutBrief = {
    playerName: "Scorer",
    clubName: "Arsenal",
    positions: ["ST"],
    availability: "available",
    availabilityReason: null,
    sidelineKind: null,
    stars: [{ area: "Forward", role: "Poacher", stars: 4 }],
    shape: [{ position: "ST", role: "Poacher" }],
    matches: [],
    missedInARow: null,
    fixtures: [],
  };
  const PLAYED = gameModeOf({ format: "headToHead" });

  test("every league today: his role stars, and each slot with its role", () => {
    const prompt = reportPrompt(brief, PLAYED);
    expect(prompt).toContain("Role stars: Poacher (Forward) 4 stars.");
    expect(prompt).toContain("Manager's formation: ST as Poacher.");
  });

  test("whether he can play next, with the feed's reason where it has one", () => {
    expect(reportPrompt(brief, PLAYED)).toContain("Next match: available.\n");
    expect(reportPrompt({ ...brief, availability: "out", availabilityReason: "Red Card Suspension" }, PLAYED)).toContain("Next match: out (Red Card Suspension).");
  });

  test("no stars shown: no role stars line; no roles scored: each slot its position alone", () => {
    const prompt = reportPrompt(brief, { ...PLAYED, showsStars: false, scoresRoles: false });
    expect(prompt).not.toContain("Role stars");
    expect(prompt).toContain("Manager's formation: ST.");
  });

  test("S22.8 a classic league's report is told of no formation, only who starts where", () => {
    const mode = gameModeOf({ format: "headToHead", classic: true });
    const prompt = reportPrompt(brief, mode);
    expect(prompt).toContain("This league plays no formations");
    expect(prompt).toContain("Manager's starters by position: ST."); // one-home-ok: the brief's own line, checked as Claude reads it
    expect(prompt).not.toContain("Manager's formation");
  });
});

describe("no other team can tell whom a manager scouts", () => {
  test("another manager sees none of his scouts or reports", async () => {
    await (await as(ANN)).send(SCORER.playerId);
    const bob = await as(BOB);
    expect(await bob.mine()).toEqual({ scouts: 3, out: [], reports: [], left: [] });
    await dayPasses();
    expect(await bob.mine()).toEqual({ scouts: 3, out: [], reports: [], left: [] });
    expect(await bob.onPlayer(SCORER.playerId)).toEqual([]);
  });

  test("another manager can send his own scout to the same player", async () => {
    await (await as(ANN)).send(SCORER.playerId);
    await (await as(BOB)).send(SCORER.playerId);
    expect((await (await as(BOB)).mine())?.out.map((scout) => scout.name)).toEqual(["Scorer"]);
  });
});
