import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { UP_NEXT_EMAIL_OVER_MS } from "../../../convex/draft/draftLetters";
import { draftOf } from "../../../convex/draft/draftRow";
import { draftStartRefusals } from "../../../convex/draft/draftStart";
import { momentIn } from "../../../convex/shared/moments";
import { UP_NEXT_SUBJECT as UP_NEXT, upNextEmailSubject } from "../../../convex/mail/draftLetterWords";
import { DAY_MS, HOUR_MS, SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { changeEveryRules, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { ADMIN, COMMISSIONER, LEAGUE_NAME, type TestConvex, ANN, BOB, TEAM_1, TEAM_2, freshLeague, lettersAsRead, lettersMark, type LettersMark } from "../../support/convex/leagues.harness";
import { startingName } from "../../../convex/mail/letterWords";
import { fakeResend, SITE_URL, spendTodaysEmails, type SentEmail } from "../../support/convex/signIn.harness";
import { silenceConsoleError, silenceConsoleWarn } from "../../support/convex/test.harness";

// The draft's letters (spec/04, Mail; #1102), Craig's "Up next + draft over" (4 Nov 2026): the
// manager whose pick's clock starts is told he is up next, by email too when the clock is over 10
// minutes (spec/11); the whole league gets a letter when the draft ends and when the commissioner
// pauses it, none when he resumes; and the commissioner gets one when a start date can't start it.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
let sent: SentEmail[];

const MIDS = [101, 102, 103, 104].map((code) => midfielder(code));
const [A1, A2, A3, A4] = MIDS.map(({ playerId }) => playerId);

const { as, start, pick, pause, resume, pass, read, setPickSeconds, setSquadSize, commissionerUndo, pickFor } = draftSteps(() => ({ t, leagueId }));
const letters = () => lettersAsRead(t);
/** The letters filed since `before` of them were. */
const lettersSince = (before: LettersMark) => lettersAsRead(t, before);
/** The up-next emails sent, leaving out the harness's sign-in links. */
const upNextEmails = () => sent.filter(({ subject }) => subject.startsWith(UP_NEXT_EMAIL));
/** How the up-next email's subject starts, before the time it was sent. */
const UP_NEXT_EMAIL = upNextEmailSubject(LEAGUE_NAME);

beforeEach(async () => {
  ({ t, leagueId, teams, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await setSquadSize(2);
});

describe("you're up next", () => {
  test("goes to the first pick's manager as the draft starts, unread, with his deadline", async () => {
    const before = await lettersMark(t);
    const now = Date.now();
    await start();

    expect(await lettersSince(before)).toEqual([
      {
        to: ANN,
        // Written out here, as in the draft-over letter below, so the subject's wording stays pinned.
        subject: "You're up next in the draft",
        body: `You're on the clock for ${TEAM_1}: round 1, pick 1. Make your pick by ${momentIn(now + FIRST_PICK_MS, undefined)}, or the draft picks for you.`, // one-home-ok: the letter's sentence, not the top button's words
        read: false,
      },
    ]);
  });

  test("goes only to the next pick's manager after a pick, its deadline after the 10 seconds' wait", async () => {
    await start();
    const before = await lettersMark(t);
    await pick(ANN, A1);
    const at = Date.now();
    // Only once his 10 seconds to undo it are up (Craig, 11 Nov 2026, on #1458).
    await pass(PICK_GAP_MS - 1);
    expect(await lettersSince(before)).toEqual([]);
    await pass(1);

    expect(await lettersSince(before)).toEqual([
      {
        to: BOB,
        subject: UP_NEXT,
        body: `You're on the clock for ${TEAM_2}: round 1, pick 2. Make your pick by ${momentIn(at + PICK_GAP_MS + FIRST_PICK_MS, undefined)}, or the draft picks for you.`, // one-home-ok: the letter's sentence, not the top button's words
        read: false,
      },
    ]);
  });

  test("goes after a pick the draft made when the clock ran out too", async () => {
    await start();
    const before = await lettersMark(t);
    await pass(FIRST_PICK_MS);

    expect((await lettersSince(before)).map(({ to, subject }) => ({ to, subject }))).toEqual([{ to: BOB, subject: UP_NEXT }]);
  });

  test("goes to no one for a team with no manager", async () => {
    await t.run((ctx) => ctx.db.patch("teams", teams[0], { managerEmail: undefined }));
    const before = await lettersMark(t);
    await start();

    expect(await lettersSince(before)).toEqual([]);
  });

  // Craig, 11 Nov 2026, on #1485: when the draft picks for him at once there is nothing for him to do.
  test("goes to no one, by letter or email, whose manager chose auto-pick, as his pick is made at once", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1);
    await (await as(ANN)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
    await start();
    await pass(0);

    expect((await letters()).filter(({ to, subject }) => to === ANN && subject === UP_NEXT)).toEqual([]);
    expect(upNextEmails().filter(({ to }) => to === ANN)).toEqual([]);
  });

  test("goes to no one whose team is on auto-pick past its first pick there", async () => {
    await start();
    await t.run(async (ctx) => {
      const draft = await draftOf(ctx, leagueId);
      await ctx.db.patch("drafts", draft!._id, { timeouts: [{ teamId: teams[1], count: 2, autoPick: "atOnce" }] });
    });
    const before = await lettersMark(t);
    await pick(ANN, A1);

    expect(await lettersSince(before)).toEqual([]);
  });
});

describe("the email", () => {
  test("isn't sent for a clock of 10 minutes or less", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS);
    await start();
    await pass(0);

    expect(upNextEmails()).toEqual([]);
  });

  test("S25.4, spec/11: for a clock over 10 minutes, has the letter's words, its subject names the league and ends with the time sent, and it ends with the site's address (#4457)", async () => {
    const pickSeconds = UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1;
    await setPickSeconds(pickSeconds);
    const now = Date.now();
    await start();
    await pass(0);

    expect(upNextEmails()).toMatchObject([
      {
        to: ANN,
        subject: `${UP_NEXT_EMAIL}, ${momentIn(now, undefined)}`,
        text: `You're on the clock for ${TEAM_1}: round 1, pick 1. Make your pick by ${momentIn(now + pickSeconds * SECOND_MS, undefined)}, or the draft picks for you.\n\n${SITE_URL}`, // one-home-ok: the letter's sentence, not the top button's words
      },
    ]);
  });

  test("isn't sent once the day's emails are gone, and is logged; the letter still goes", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1);
    await as(COMMISSIONER);
    await spendTodaysEmails(t);
    const warn = silenceConsoleWarn();
    await start();
    await pass(0);

    expect(upNextEmails()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`${ANN} wasn't emailed that they're up next`));
    expect((await letters()).filter(({ subject }) => subject === UP_NEXT)).toHaveLength(1);
  });

  test("spec/11: refused by the email provider, is logged, and the draft carries on with the letter filed", async () => {
    await setPickSeconds(HOUR_MS / SECOND_MS);
    fakeResend(500);
    const logged = silenceConsoleError();
    await start();
    await pass(0);

    expect(logged).toHaveBeenCalledWith(expect.stringContaining(`The email saying ${ANN} is up next in the draft wasn't sent`), expect.any(Error));
    expect(await read()).toMatchObject({ status: "live", onTheClock: { pick: 1, teamId: teams[0] } });
    expect((await letters()).filter(({ subject }) => subject === UP_NEXT)).toMatchObject([{ to: ANN }]);
  });
});

describe("the draft over", () => {
  test("files one letter to everyone in the league after the last pick, and no up-next", async () => {
    await start();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    await pick(BOB, A2);
    await pass(PICK_GAP_MS);
    await pick(BOB, A3);
    await pass(PICK_GAP_MS);
    const before = await lettersMark(t);
    await pick(ANN, A4);
    await pass(PICK_GAP_MS);

    const over ={ subject: "The draft is over", body: "All 4 picks are made.", read: false };
    expect(await lettersSince(before)).toEqual([COMMISSIONER, ANN, BOB].map((to) => ({ to, ...over })));
  });

  test("S16.12, S04.84: the over letter links to the draft report; the paused letter still links to the draft room", async () => {
    await start();
    await pause();
    await resume();
    for (const [manager, code] of [[ANN, A1], [BOB, A2], [BOB, A3], [ANN, A4]] as const) {
      await pick(manager, code);
      await pass(PICK_GAP_MS);
    }
    const links = await t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter(({ to }) => to === ANN).map(({ subject, link }) => ({ subject, link })));
    expect(links.find(({ subject }) => subject === "The draft is paused")?.link).toEqual({ to: "draft" });
    expect(links.find(({ subject }) => subject === "The draft is over")?.link).toEqual({ to: "draftReport" });
    // And the draft holds when it ended, for Home's line to the report.
    expect((await t.run((ctx) => draftOf(ctx, leagueId)))?.endedAt).toBe(Date.now());
  });

  test("ending after the deadline of the gameweek scoring was to start in tells the commissioner it starts in the next (#1097)", async () => {
    // Gameweek 1 has begun and gameweek 2 hasn't.
    await holdGameweeks(t, { next: 2, kicksOffIn: DAY_MS });
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: 1 }));
    await start();
    for (const [manager, code] of [[ANN, A1], [BOB, A2], [BOB, A3]] as const) {
      await pick(manager, code);
      await pass(PICK_GAP_MS);
    }
    const before = await lettersMark(t);
    await pick(ANN, A4);
    await pass(PICK_GAP_MS);

    expect((await lettersSince(before)).filter(({ to }) => to === COMMISSIONER).map(({ subject, body }) => ({ subject, body }))).toEqual([
      { subject: "The draft is over", body: "All 4 picks are made." },
      {
        subject: "Scoring starts in gameweek 2",
        body: "The draft finished after gameweek 1's deadline, so scoring starts in gameweek 2 instead. Squads and line-ups count from its deadline.", // one-home-ok: pins the exact words a manager reads
      },
    ]);
  });
});

describe("a pause", () => {
  test("files a letter to everyone in the league, the commissioner's read; a resume files none", async () => {
    await start();
    const before = await lettersMark(t);
    await pause();

    const paused = { subject: "The draft is paused", body: `${startingName(COMMISSIONER)} paused the draft.` };
    expect(await lettersSince(before)).toEqual([
      { to: COMMISSIONER, ...paused, read: true },
      { to: ANN, ...paused, read: false },
      { to: BOB, ...paused, read: false },
    ]);

    const afterPause = await lettersMark(t);
    await resume();
    expect(await lettersSince(afterPause)).toEqual([]);
  });
});

// Craig, 11 Nov 2026, on #1461: told at once, with no deadline, as his clock starts on resume.
describe("you're up next while the draft is paused (Craig, 11 Nov 2026, on #1461, S04.14)", () => {
  const PAUSED_ANN = `You're up next for ${TEAM_1}: round 1, pick 1. The draft is paused; your clock starts when it resumes.`;

  test("after the commissioner's undo, goes by letter and email with no deadline, and resuming sends no other", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1);
    await start();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    await pause();
    const [before, emailsBefore] = [await lettersMark(t), upNextEmails().length];
    await commissionerUndo();
    await pass(0);

    expect((await lettersSince(before)).filter(({ subject }) => subject === UP_NEXT)).toEqual([{ to: ANN, subject: UP_NEXT, body: PAUSED_ANN, read: false }]);
    expect(upNextEmails().slice(emailsBefore)).toMatchObject([{ to: ANN, text: `${PAUSED_ANN}\n\n${SITE_URL}` }]);

    const afterUndo = await lettersMark(t);
    await resume();
    await pass(0);
    expect(await lettersSince(afterUndo)).toEqual([]);
    expect(upNextEmails().slice(emailsBefore)).toHaveLength(1);
  });

  test("after the commissioner's pick for a team, goes to the next manager with no deadline", async () => {
    await start();
    await pause();
    const before = await lettersMark(t);
    await pickFor(teams[0], A1);

    expect((await lettersSince(before)).filter(({ subject }) => subject === UP_NEXT)).toEqual([
      { to: BOB, subject: UP_NEXT, body: `You're up next for ${TEAM_2}: round 1, pick 2. The draft is paused; your clock starts when it resumes.`, read: false },
    ]);
  });
});

describe("a start date the draft can't start on", () => {
  const NOT_STARTED = "The draft didn't start";

  test("files the commissioner a letter saying why, and no one else", async () => {
    const startsAt = Date.now() + DAY_MS;
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.setStart, { leagueId, startsAt });
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: null } }));
    const before = await lettersMark(t);
    const warn = silenceConsoleWarn();
    await pass(DAY_MS);

    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`draft didn't start at its date, and waits for its commissioner: ${draftStartRefusals.noSquadSize}`));
    expect(await lettersSince(before)).toEqual([
      {
        to: COMMISSIONER,
        subject: NOT_STARTED,
        body: `The draft was due to start on ${momentIn(startsAt, undefined)} but couldn't. ${draftStartRefusals.noSquadSize} Press start or set a new date.`, // one-home-ok: pins the exact words a manager reads
        read: false,
      },
    ]);
  });

  test("S16.12: links the commissioner to the draft room, where he can start it or set a new date, not the read-only Rules", async () => {
    await (await as(COMMISSIONER)).mutation(api.draft.draftStart.setStart, { leagueId, startsAt: Date.now() + DAY_MS });
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: null } }));
    silenceConsoleWarn();
    await pass(DAY_MS);

    const filed = await t.run((ctx) => ctx.db.query("letters").collect());
    expect(filed.filter(({ subject }) => subject === NOT_STARTED).map(({ link }) => link)).toEqual([{ to: "draft" }]);
  });

  describe("as it came while the league was being deleted", () => {
    const setStart = async (startsAt: number) => (await as(COMMISSIONER)).mutation(api.draft.draftStart.setStart, { leagueId, startsAt });

    test.each([COMMISSIONER, ADMIN])("files the commissioner the letter once %s undoes that, and no manager; the date stays cleared", async (deleter) => {
      silenceConsoleWarn();
      const startsAt = Date.now() + HOUR_MS;
      await setStart(startsAt);
      await deletes(t, deleter, leagueId);
      const before = await lettersMark(t);
      await pass(2 * HOUR_MS);
      expect(await lettersSince(before)).toEqual([]);

      await undoes(t, deleter, leagueId);
      const since = await lettersSince(before);
      expect(since.filter(({ subject }) => subject === NOT_STARTED)).toEqual([
        {
          to: COMMISSIONER,
          subject: NOT_STARTED,
          body: `The draft was due to start on ${momentIn(startsAt, undefined)} but couldn't. The league was being deleted. Press start or set a new date.`, // one-home-ok: pins the exact words a manager reads
          read: false,
        },
      ]);
      expect(since.map(({ to }) => to)).not.toContain(ANN);
      expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
    });

    test("files nothing when undone before the date, and the draft starts on it", async () => {
      await setStart(Date.now() + 2 * HOUR_MS);
      await deletes(t, COMMISSIONER, leagueId);
      await pass(HOUR_MS);
      await undoes(t, COMMISSIONER, leagueId);
      await pass(HOUR_MS);

      expect((await read()).status).toBe("live");
      expect((await letters()).map(({ subject }) => subject)).not.toContain(NOT_STARTED);
    });

    test("undone as the date comes, before the start runs, waits too rather than starting after the letter", async () => {
      silenceConsoleWarn();
      const startsAt = Date.now() + HOUR_MS;
      await setStart(startsAt);
      await deletes(t, COMMISSIONER, leagueId);
      vi.setSystemTime(startsAt);
      await undoes(t, COMMISSIONER, leagueId);
      await pass(HOUR_MS);

      expect(await read()).toMatchObject({ status: "waiting", startsAt: null });
      expect((await letters()).filter(({ subject }) => subject === NOT_STARTED)).toHaveLength(1);
    });
  });
});
