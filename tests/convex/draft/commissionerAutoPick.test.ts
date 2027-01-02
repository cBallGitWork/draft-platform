import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { commissionerRefusals } from "../../../convex/draft/draftCommissioner";
import { refusals } from "../../../convex/shared/leagueAccess";
import { draftSteps, midfielder, SHORT_PICK_MS, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { changeEveryRules, HELD_FIRST_RULES } from "../../support/convex/leagueRules.harness";
import { draftPutOnAutoPickLetter } from "../../../convex/mail/draftLetterWords";
import { startingName } from "../../../convex/mail/letterWords";
import { ANN, BOB, COMMISSIONER, freshLeague, lettersAsRead, TEAM_1, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The commissioner puts one absent manager's team on auto-pick while the draft runs (spec/04, The
// commissioner, S04.45): its full clock first, then each pick at once, as for a manager put on it by
// missed picks; the manager takes control back himself.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const MIDS = [101, 102, 103, 104, 105, 106].map((code) => midfielder(code));
const [P1, P2, P3] = MIDS.map(({ playerId }) => playerId);

const { as, start, pause, resume, pick, pass, commissionerUndo: undo } = draftSteps(() => ({ t, leagueId }));
const putOn = async (teamId: Id<"teams">, email = COMMISSIONER) => (await as(email)).mutation(api.draft.draftCommissioner.putOnAutoPick, { leagueId, teamId });
const takeBack = async (email: string) => (await as(email)).mutation(api.draft.autoPickSwitch.takeControlBack, { leagueId });
const picked = () => t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ pick, teamId, auto }) => ({ pick, teamId, auto: auto === true })));
const timeouts = () => t.run(async (ctx) => (await ctx.db.query("drafts").unique())?.timeouts ?? null);
const yourAutoPick = async (email: string) => (await (await as(email)).query(api.draft.draftBoard.ofLeague, { leagueId })).yourAutoPick;
const teamsOnAutoPick = async () => (await (await as(COMMISSIONER)).query(api.draft.draftCommissioner.panel, { leagueId })).onAutoPick;

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await changeEveryRules(t, leagueId, (rules) => ({
    ...rules,
    squad: { size: { minimum: 1, maximum: 3 }, minimumByArea: null, maxPerClub: null },
    draft: { ...HELD_FIRST_RULES.draft!, pickSeconds: SHORT_PICK_SECONDS, timeoutsBeforeAutoPick: 3 },
  }));
});

// Two teams snake: Ann has picks 1, 4 and 5; Bob 2, 3 and 6.
describe("S04.45: the commissioner puts a team on auto-pick", () => {
  test("S04.45: the clock running when he presses runs out in full, then the next pick is made at once", async () => {
    await start();
    await pass(SHORT_PICK_MS / 2);
    await putOn(teams[0]);
    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 0, autoPick: "fullClock" }]);
    expect(await yourAutoPick(ANN)).toEqual({ on: true, timeouts: 0, limit: 3, fullClock: true });
    expect(await teamsOnAutoPick()).toEqual([teams[0]]);

    await pass(SHORT_PICK_MS / 2 - 1);
    expect(await picked()).toEqual([]);
    await pass(1);
    expect(await picked()).toEqual([{ pick: 1, teamId: teams[0], auto: true }]);
    expect(await yourAutoPick(ANN)).toEqual({ on: true, timeouts: 1, limit: 3 });

    await pass(PICK_GAP_MS);
    await pick(BOB, P2);
    await pass(PICK_GAP_MS);
    await pick(BOB, P3);
    await pass(PICK_GAP_MS);
    expect(await picked()).toHaveLength(4);
    expect((await picked())[3]).toEqual({ pick: 4, teamId: teams[0], auto: true });
  });

  test("S04.45: a team put on while another is on the clock runs its full clock at its own turn, then picks at once", async () => {
    await start();
    await putOn(teams[1]);
    await pick(ANN, P1);
    await pass(PICK_GAP_MS + SHORT_PICK_MS - 1);
    expect(await picked()).toHaveLength(1);
    await pass(1);
    expect((await picked())[1]).toEqual({ pick: 2, teamId: teams[1], auto: true });

    await pass(PICK_GAP_MS);
    expect((await picked())[2]).toEqual({ pick: 3, teamId: teams[1], auto: true });
  });

  test("S04.45: its manager takes control back, his clock his own again", async () => {
    await start();
    await putOn(teams[0]);
    await takeBack(ANN);

    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 0 }]);
    await pick(ANN, P1);
    expect(await picked()).toEqual([{ pick: 1, teamId: teams[0], auto: false }]);
  });

  test("S04.45: works while paused, the full clock waiting for the resume", async () => {
    await start();
    await pause();
    await putOn(teams[0]);
    await pass(SHORT_PICK_MS * 10);
    expect(await picked()).toEqual([]);

    await resume();
    await pass(SHORT_PICK_MS - 1);
    expect(await picked()).toEqual([]);
    await pass(1);
    expect(await picked()).toHaveLength(1);
  });

  test("S04.45: undoing its first auto-pick leaves the team on auto-pick, its full clock to run again", async () => {
    await start();
    await putOn(teams[0]);
    await pass(SHORT_PICK_MS);
    await undo();

    expect(await timeouts()).toEqual([{ teamId: teams[0], count: 0, autoPick: "fullClock" }]);
    expect(await yourAutoPick(ANN)).toMatchObject({ on: true, fullClock: true });
  });

  test("S04.45: files a letter to everyone in the league, saying who did it, to which team, and that its manager can take control back", async () => {
    await start();
    const before = (await lettersAsRead(t)).length;
    await putOn(teams[0]);

    const put = draftPutOnAutoPickLetter(startingName(COMMISSIONER), TEAM_1);
    expect(put.subject).toContain(TEAM_1);
    expect((await lettersAsRead(t)).slice(before)).toEqual([
      { to: COMMISSIONER, ...put, read: true },
      { to: ANN, ...put, read: false },
      { to: BOB, ...put, read: false },
    ]);
  });

  test("S04.45: is refused before the start, to anyone who doesn't run the league, for a team with no manager or on it already, and once the draft is over", async () => {
    await expectRefused(putOn(teams[0]), commissionerRefusals.notStarted);
    await t.run((ctx) => ctx.db.patch("teams", teams[1], { managerEmail: undefined }));
    await start();
    await expectRefused(putOn(teams[0], ANN), refusals.notRunner);
    await expectRefused(putOn(teams[1]), commissionerRefusals.noManager(await teamName(t, teams[1])));
    await putOn(teams[0]);
    await expectRefused(putOn(teams[0]), commissionerRefusals.onAutoPick(await teamName(t, teams[0])));
    for (let made = 0; made < 6; made++) await pass(PICK_GAP_MS + SHORT_PICK_MS);
    expect(await picked()).toHaveLength(6);
    await pass(PICK_GAP_MS);
    await expectRefused(putOn(teams[0]), commissionerRefusals.over);
  });
});
