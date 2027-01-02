import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { UP_NEXT_EMAIL_OVER_MS } from "../../../convex/draft/draftLetters";
import { UP_NEXT_SUBJECT as UP_NEXT, upNextEmailSubject } from "../../../convex/mail/draftLetterWords";
import { momentIn } from "../../../convex/shared/moments";
import { SECOND_MS } from "../../../convex/shared/time";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import type { SentEmail } from "../../support/convex/signIn.harness";
import { LEAGUE_NAME, type TestConvex, ANN, BOB, TEAM_2, freshLeague, lettersAsRead } from "../../support/convex/leagues.harness";

// "You're up next" for a manager on auto-pick who takes control back with his pick next (spec/04,
// Mail and Auto-pick; #4126): the letter skipped him, as the draft was to pick for him at once, so
// he is told then, once, with his full clock. Two teams snake over two rounds: Ann has picks 1 and
// 4, Bob 2 and 3; Bob turned auto-pick on himself.

let t: TestConvex;
let leagueId: Id<"leagues">;
let sent: SentEmail[];

const MIDS = [101, 102, 103, 104].map((code) => midfielder(code));
const [A1] = MIDS.map(({ playerId }) => playerId);

const { as, start, pick, pass, pause, setPickSeconds, setSquadSize } = draftSteps(() => ({ t, leagueId }));
const takeBack = async (email: string) => (await as(email)).mutation(api.draft.autoPickSwitch.takeControlBack, { leagueId });
const upNextTo = async (email: string) => (await lettersAsRead(t)).filter(({ to, subject }) => to === email && subject === UP_NEXT);

beforeEach(async () => {
  ({ t, leagueId, sent } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await setSquadSize(2);
  await (await as(BOB)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
});

describe("taking control back (S04.29) sends you're up next", () => {
  test("S04.29: in the 10 seconds before his pick, after an auto-pick, at once with his full clock, and only once", async () => {
    await start();
    await pass(FIRST_PICK_MS);
    expect(await upNextTo(BOB)).toEqual([]);
    const at = Date.now();

    await takeBack(BOB);
    const told = await upNextTo(BOB);
    expect(told).toHaveLength(1);
    // Pick 2, its full clock from when it starts, after the 10 seconds.
    expect(told[0].body).toContain(`${TEAM_2}: round 1, pick 2`);
    expect(told[0].body).toContain(momentIn(at + PICK_GAP_MS + FIRST_PICK_MS, undefined));
    await pass(PICK_GAP_MS);
    expect(await upNextTo(BOB)).toHaveLength(1);
  });

  test("S04.29: in the 10 seconds after a manager's own pick, once, as his clock starts", async () => {
    await start();
    await pick(ANN, A1);
    await takeBack(BOB);
    expect(await upNextTo(BOB)).toEqual([]);

    await pass(PICK_GAP_MS);
    expect(await upNextTo(BOB)).toHaveLength(1);
  });

  test("S04.29: nothing extra with someone else's pick on the clock", async () => {
    await start();
    await takeBack(BOB);
    expect(await upNextTo(BOB)).toEqual([]);
  });

  test("S04.29: told as his clock starts, then paused, auto-pick on and control back: still one letter and one email (#4209)", async () => {
    await setPickSeconds(UP_NEXT_EMAIL_OVER_MS / SECOND_MS + 1);
    await start();
    await takeBack(BOB);
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    const emailsTo = (email: string) => sent.filter(({ to, subject }) => to === email && subject.startsWith(upNextEmailSubject(LEAGUE_NAME)));
    expect(await upNextTo(BOB)).toHaveLength(1);
    expect(emailsTo(BOB)).toHaveLength(1);

    await pause();
    await (await as(BOB)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
    await takeBack(BOB);
    expect(await upNextTo(BOB)).toHaveLength(1);
    expect(emailsTo(BOB)).toHaveLength(1);
  });
});
