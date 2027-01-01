import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { UP_NEXT_SUBJECT } from "../../../convex/mail/draftLetterWords";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { MINUTE_MS, SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { historyOf } from "../../../convex/rules/rulesHistory";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { COMMISSIONER, eventsIn, lettersAfter, lettersMark, type LettersMark, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { silenceConsoleWarn, siteDown } from "../../support/convex/test.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// The pick clock (spec/04, The picks; #1091): each pick runs on the league's pick time, the first
// from the start and each after 10 seconds from the pick before; when a clock runs out the draft
// picks for the team (with nothing listed or ranked, newcomers A to Z: autoPick.test.ts), and a team with no manager is
// picked for at once. No pick files a Mail letter.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const ARSENAL_MIDS = [101, 102, 103, 104].map((code) => midfielder(code));
const CHELSEA_MIDS = [201, 202].map((code) => midfielder(code, CHELSEA));
const [A1, A2] =ARSENAL_MIDS.map(({ code }) => code);
const [C1] = CHELSEA_MIDS.map(({ code }) => code);

const setSquadRules = (squad: Partial<LeagueRules["squad"]>) =>
  changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum: 2 }, minimumByArea: null, maxPerClub: null, ...squad } }));

const { as, read, start, pause, resume, pick, pass, setPickSeconds } = draftSteps(() => ({ t, leagueId }));
const picks = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ pick, teamId, playerCode, at }) => ({ pick, teamId, playerCode, at })));
const letterCount = () => lettersMark(t);
const newLetterSubjects = async (after: LettersMark) => (await lettersAfter(t, after)).map(({ subject }) => subject);

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [...ARSENAL_MIDS, ...CHELSEA_MIDS]);
  });
  await setSquadRules({});
});

describe("the clock", () => {
  test("starts with the draft and runs for the league's pick time", async () => {
    await setPickSeconds(30);
    const now = Date.now();
    await start();

    expect(await read()).toMatchObject({ onTheClock: { pick: 1, teamId: teams[0] }, clock: { startsAt: now, endsAt: now + 30 * SECOND_MS } });
  });

  test("runs out, and the draft picks the first legal player for the team, filed as its manager's", async () => {
    await start();
    await pass(FIRST_PICK_MS - 1);
    expect(await picks()).toEqual([]);

    await pass(1);
    const at = Date.now();
    expect(await picks()).toEqual([{ pick: 1, teamId: teams[0], playerCode: A1, at }]);
    expect((await eventsIn(t, leagueId)).filter(({ kind }) => kind === "playerDrafted")).toEqual([
      { by: ANN, kind: "playerDrafted", playerCode: A1, playerName: "Player 101", teamId: teams[0], teamName: teamNumbered(1) },
    ]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2, teamId: teams[1] }, clock: { startsAt: at + PICK_GAP_MS, endsAt: at + PICK_GAP_MS + FIRST_PICK_MS } });
  });

  test("starts 10 seconds after a manager's pick, and the clock he beat never fires", async () => {
    await start();
    await pass(FIRST_PICK_MS / 2);
    await pick(ANN, A2);
    const at = Date.now();

    expect(await read()).toMatchObject({ onTheClock: { pick: 2, teamId: teams[1] }, clock: { startsAt: at + PICK_GAP_MS, endsAt: at + PICK_GAP_MS + FIRST_PICK_MS } });
    await pass(PICK_GAP_MS + FIRST_PICK_MS - 1);
    expect((await picks()).map(({ pick }) => pick)).toEqual([1]);
  });

  test("takes the league's pick time as each clock starts, a change reaching the next pick", async () => {
    await start();
    await setPickSeconds(20);
    await pick(ANN, A1);
    const at = Date.now();

    expect(await read()).toMatchObject({ clock: { startsAt: at + PICK_GAP_MS, endsAt: at + PICK_GAP_MS + 20 * SECOND_MS } });
  });

  test("a test's pick time change keeps the league's other draft rules (#1782)", async () => {
    const timeoutsBeforeAutoPick = 5;
    const undrafted = "freeAgents";
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, draft: { ...rules.draft!, timeoutsBeforeAutoPick, undrafted } }));
    await setPickSeconds(30);

    const draftRules = await t.run(async (ctx) => (await historyOf(ctx, leagueId)).map(({ rules }) => rules!.draft));
    expect(draftRules).not.toEqual([]);
    for (const draft of draftRules) expect(draft).toEqual({ pickSeconds: 30, timeoutsBeforeAutoPick, undrafted });
  });

  test("stops once the last pick is made", async () => {
    await start();
    for (let made = 0; made < 4; made++) await pass(FIRST_PICK_MS + PICK_GAP_MS);
    await pass(PICK_GAP_MS);

    expect(await read()).toMatchObject({ status: "over", picksMade: 4 });
    expect(await t.run((ctx) => ctx.db.query("drafts").unique())).not.toHaveProperty("clock");
  });
});

describe("the draft's pick", () => {
  test("skips a player the team can't legally take", async () => {
    await setSquadRules({ maxPerClub: 1 });
    await start();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    await pick(BOB, A2);
    await pass(PICK_GAP_MS + FIRST_PICK_MS);

    expect((await picks()).map(({ playerCode }) => playerCode)).toEqual([A1, A2, C1]);
  });

  test("is made at once for a team with no manager, filed as the commissioner's, and the next clock waits 10 seconds", async () => {
    await t.run((ctx) => ctx.db.patch("teams", teams[0], { managerEmail: undefined }));
    const now = Date.now();
    await start();
    await pass(0);

    expect(await picks()).toEqual([{ pick: 1, teamId: teams[0], playerCode: A1, at: now }]);
    expect((await eventsIn(t, leagueId)).filter(({ kind }) => kind === "playerDrafted")).toMatchObject([{ by: COMMISSIONER, teamId: teams[0] }]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2, teamId: teams[1] }, clock: { startsAt: now + PICK_GAP_MS } });
  });

  test("waits for the 10 seconds after the pick before a team with no manager", async () => {
    await t.run((ctx) => ctx.db.patch("teams", teams[1], { managerEmail: undefined }));
    await start();
    await pick(ANN, A2);
    await pass(PICK_GAP_MS - 1);
    expect(await picks()).toHaveLength(1);

    await pass(1);
    expect((await picks()).map(({ teamId, playerCode }) => ({ teamId, playerCode }))).toEqual([
      { teamId: teams[0], playerCode: A2 },
      { teamId: teams[1], playerCode: A1 },
    ]);
  });
});

describe("Mail", () => {
  // The second pick's up-next goes once the draft makes that pick (S04.77), leaving the third's.
  test("gets no letter for any pick, the manager's or the draft's: only the next manager's up-next (draftLetters.test.ts)", async () => {
    await start();
    const before = await letterCount();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS + FIRST_PICK_MS);

    expect((await picks()).map(({ playerCode }) => playerCode)).toEqual([A1, A2]);
    expect(await newLetterSubjects(before)).toEqual([UP_NEXT_SUBJECT]);
  });
});

// spec/04, Auto-pick, S04.22 (Craig, 14 Nov 2026, grill batch 2, on #2204): a clock that ran out
// while the site was down fires no auto-pick and counts no timeout; the turn gets its full clock
// again, as after a resume, and everyone sees the draft resumed after a break.
describe("after the site was down", () => {
  const OUTAGE_MS = 20 * MINUTE_MS;
  const timeouts = () => t.run(async (ctx) => (await ctx.db.query("drafts").unique())?.timeouts ?? []);

  test("S04.22 a clock that ran out in the outage fires no auto-pick, counts no timeout and restarts on its full clock", async () => {
    await start();
    await pass(FIRST_PICK_MS / 2);
    siteDown(OUTAGE_MS);
    await pass(FIRST_PICK_MS / 2);
    const back = Date.now();

    expect(await picks()).toEqual([]);
    expect(await timeouts()).toEqual([]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 1, teamId: teams[0] }, clock: { startsAt: back, endsAt: back + FIRST_PICK_MS, afterBreak: true } });
  });

  test("S04.22 a pick running under a minute late is no outage: it is made and its timeout counted (Craig, 15 Nov 2026, on #2241)", async () => {
    await start();
    siteDown(45 * SECOND_MS);
    await pass(FIRST_PICK_MS);

    expect((await picks()).map(({ playerCode }) => playerCode)).toEqual([A1]);
    expect(await timeouts()).toMatchObject([{ teamId: teams[0], count: 1 }]);
  });

  test("S04.22 a pick running a minute late means the site was down: its clock restarts (Craig, 15 Nov 2026, on #2241)", async () => {
    await start();
    siteDown(MINUTE_MS);
    await pass(FIRST_PICK_MS);

    expect(await picks()).toEqual([]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 1 }, clock: { afterBreak: true } });
  });

  // As after a resume, which sends none (S04.14): Craig, 15 Nov 2026, on #2275.
  test("S04.22 the clock that restarts after the outage sends its manager no fresh up-next letter", async () => {
    await start();
    const before = await letterCount();
    siteDown(OUTAGE_MS);
    await pass(FIRST_PICK_MS);

    expect(await read()).toMatchObject({ onTheClock: { pick: 1 }, clock: { afterBreak: true } });
    expect(await newLetterSubjects(before)).toEqual([]);
  });

  // Not a second letter: the one he is owed for the pick before his, held for its 10 seconds (#1458).
  test("S04.22 a manager whose turn came in the outage gets one up-next letter, with the restarted clock's deadline", async () => {
    await start();
    await pick(ANN, A1);
    const before = await letterCount();
    siteDown(OUTAGE_MS);
    await pass(PICK_GAP_MS);
    const endsAt = Date.now() + FIRST_PICK_MS;

    expect(await read()).toMatchObject({ onTheClock: { pick: 2 }, clock: { endsAt, afterBreak: true } });
    expect(await newLetterSubjects(before)).toEqual([UP_NEXT_SUBJECT]);
    const upNext = await t.run(async (ctx) => (await ctx.db.query("letters").collect()).at(-1));
    expect(upNext?.moments).toEqual([endsAt]);

    await pass(FIRST_PICK_MS);
    expect((await picks()).map(({ playerCode }) => playerCode)).toEqual([A1, A2]);
  });

  test("S04.22 the restarted clock runs out as any other: the pick is made, a timeout counted, and the next clock is no longer after a break", async () => {
    await start();
    siteDown(OUTAGE_MS);
    await pass(FIRST_PICK_MS);
    await pass(FIRST_PICK_MS);

    expect((await picks()).map(({ playerCode }) => playerCode)).toEqual([A1]);
    expect(await timeouts()).toMatchObject([{ teamId: teams[0], count: 1 }]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2 }, clock: expect.not.objectContaining({ afterBreak: true }) });
  });

  test("S04.22 a team with no manager, whose turn came in the outage, is picked for at once on the clock that restarts", async () => {
    await t.run((ctx) => ctx.db.patch("teams", teams[1], { managerEmail: undefined }));
    await start();
    await pick(ANN, A2);
    siteDown(OUTAGE_MS);
    await pass(PICK_GAP_MS);

    expect((await picks()).map(({ teamId, playerCode }) => ({ teamId, playerCode }))).toEqual([
      { teamId: teams[0], playerCode: A2 },
      { teamId: teams[1], playerCode: A1 },
    ]);
  });

  // The commissioner is there to pick for it, as a manager is for his own (Craig, 30 Dec 2026).
  test("S04.51 a team the commissioner picks for gets its full clock again, its clock run out or its turn come in the outage", async () => {
    await t.run((ctx) => ctx.db.patch("teams", teams[0], { managerEmail: undefined, commissionerPicks: true }));
    await t.run((ctx) => ctx.db.patch("teams", teams[1], { managerEmail: undefined, commissionerPicks: true }));
    await start();
    siteDown(OUTAGE_MS);
    await pass(FIRST_PICK_MS);
    const back = Date.now();

    expect(await picks()).toEqual([]);
    expect(await read()).toMatchObject({ onTheClock: { pick: 1, teamId: teams[0] }, clock: { startsAt: back, endsAt: back + FIRST_PICK_MS, afterBreak: true } });

    await pass(FIRST_PICK_MS);
    expect(await picks()).toMatchObject([{ pick: 1, playerCode: A1 }]);
    siteDown(OUTAGE_MS);
    await pass(PICK_GAP_MS + FIRST_PICK_MS);
    const backAgain = Date.now();

    expect(await picks()).toHaveLength(1);
    expect(await read()).toMatchObject({ onTheClock: { pick: 2, teamId: teams[1] }, clock: { startsAt: backAgain, endsAt: backAgain + FIRST_PICK_MS, afterBreak: true } });
  });
});

// spec/04, Auto-pick, S04.5 (Craig, 8 Nov 2026, on #1334: "Auto-pick at once"): nobody can pick for
// a team whose manager has gone, so the draft does, without waiting for the clock.
describe("a manager who goes while his pick is on the clock", () => {
  const leave = async (email: string) => (await as(email)).mutation(api.leagues.teamLeaving.leave, { leagueId });
  const pickedCodes = async () => (await picks()).map(({ playerCode }) => playerCode);

  test("leaves: the draft picks for his team at once", async () => {
    await start();
    await pass(FIRST_PICK_MS / 2);
    expect(await picks()).toEqual([]);

    await leave(ANN);
    await pass(0);
    expect(await pickedCodes()).toEqual([A1]);
  });

  // #2236: a clock begun 40 seconds ago is no outage, so the at-once pick is made, with no restart.
  test("S04.22 leaves 40 seconds into a 60-second clock: the pick is made at once, and the draft didn't resume after a break", async () => {
    const warned = silenceConsoleWarn();
    await setPickSeconds(60);
    await start();
    await pass(40 * SECOND_MS);

    await leave(ANN);
    await pass(0);
    expect(await pickedCodes()).toEqual([A1]);
    expect(warned).not.toHaveBeenCalled();
  });

  test("is removed by the commissioner: the draft picks for his team at once", async () => {
    await start();
    await (await as(COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: teams[0] });
    await pass(0);
    expect(await pickedCodes()).toEqual([A1]);
  });

  test("leaves while the draft is paused: the pick waits for the resume, then is made at once", async () => {
    await start();
    await pause();
    await leave(ANN);
    await pass(FIRST_PICK_MS);
    expect(await picks()).toEqual([]);

    await resume();
    await pass(0);
    expect(await pickedCodes()).toEqual([A1]);
  });

  test("leaves while another team is on the clock: that pick still runs its clock", async () => {
    await start();
    await leave(BOB);
    await pass(FIRST_PICK_MS - 1);
    expect(await picks()).toEqual([]);
    await pass(1);
    expect(await pickedCodes()).toEqual([A1]);
  });
});
