import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { SECOND_MS } from "../../../convex/shared/time";
import { ARSENAL, insertClubs, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules, changeRules, HELD_FIRST_RULES, holdGameweeks, NO_AREA_MINIMUMS, rulesWith } from "../../support/convex/leagueRules.harness";
import { draftSteps, midfielder, SHORT_PICK_SECONDS } from "../../support/convex/draft.harness";
import { COMMISSIONER, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The draft room's commissioner panel (#1101; spec/04, The commissioner): what it reads, the pick
// time its box shows and the teams with no manager, and its box before the start, which changes
// League settings' pick time (Craig, 5 Nov 2026, on #1101).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const { as, read, start, pause, pickAndWait: pick } = draftSteps(() => ({ t, leagueId }));
const readPanel = async (email = COMMISSIONER) => (await as(email)).query(api.draft.draftCommissioner.panel, { leagueId });
const setPickTime = async (pickSeconds: number) => (await as(COMMISSIONER)).mutation(api.draft.draftCommissioner.setPickTime, { leagueId, pickSeconds });
const mark = async (teamId: Id<"teams">) => (await as(COMMISSIONER)).mutation(api.draft.draftCommissioner.markForCommissioner, { leagueId, teamId, marked: true });
const leaveTeam = (teamId: Id<"teams">) => t.run((ctx) => ctx.db.patch("teams", teamId, { managerEmail: undefined }));

const [SPARE, OTHER_SPARE] = [midfielder(2), midfielder(3)];
const ONLY_KEEPER: HeldPlayer = { ...midfielder(1), positions: ["GK"] };

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  // The squad holds 11, enough for the rules a League settings save checks.
  await changeEveryRules(t, leagueId, (rules) => ({
    ...rules,
    squad: { size: { minimum: 11, maximum: 11 }, minimumByArea: null, maxPerClub: null },
    draft: { ...HELD_FIRST_RULES.draft!, pickSeconds: SHORT_PICK_SECONDS },
  }));
});

describe("the commissioner panel's read", () => {
  test("holds the league's pick time and the teams with no manager, each marked or not", async () => {
    await leaveTeam(teams[1]);
    await mark(teams[1]);
    const { pickSeconds, unmanaged } = await readPanel();
    expect(pickSeconds).toBe(SHORT_PICK_SECONDS);
    expect(unmanaged).toEqual([expect.objectContaining({ teamId: teams[1], marked: true })]);
  });

  test("once the draft has started, holds the draft's own pick time", async () => {
    await start();
    await pause();
    await setPickTime(60);
    expect(await readPanel()).toMatchObject({ pickSeconds: 60 });
  });

  test("S04.86: says what the team on the clock must still draft, and nothing before the start", async () => {
    await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } } }));
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayers(ctx, [ONLY_KEEPER, SPARE, OTHER_SPARE]);
    });
    expect((await readPanel()).onTheClockNeeds).toEqual({ stillNeed: [], stillNeedForEleven: [] });
    await start();
    // Ann is on the clock; once she has her keeper, Bob is, twice, then Ann.
    const nowNeeded = async () => (await readPanel()).onTheClockNeeds.stillNeed;
    expect(await nowNeeded()).toEqual([{ area: "goalkeeper", count: 1 }]);
    await pick(ANN, ONLY_KEEPER.playerId);
    expect(await nowNeeded()).toEqual([{ area: "goalkeeper", count: 1 }]);
    await pick(BOB, SPARE.playerId);
    await pick(BOB, OTHER_SPARE.playerId);
    expect(await nowNeeded()).toEqual([]);
  });

  test("is refused to anyone who doesn't run the league", async () => {
    await expectRefused(readPanel(ANN), refusals.notRunner);
  });
});

describe("the pick time before the start", () => {
  test("changes League settings' pick time, which the draft starts on", async () => {
    await setPickTime(60);
    expect(await readPanel()).toMatchObject({ pickSeconds: 60 });
    await start();
    const startedAt = Date.now();
    expect(await read()).toMatchObject({ clock: { startsAt: startedAt, endsAt: startedAt + 60 * SECOND_MS } });
  });

  test("mid-season, the draft starts on the last pick time and timeout limit typed, not those in force (#1439)", async () => {
    await holdGameweeks(t, { next: 5 });
    const squad = { size: { minimum: 11, maximum: 11 }, minimumByArea: null, maxPerClub: null };
    const draft = { ...HELD_FIRST_RULES.draft!, pickSeconds: 45, timeoutsBeforeAutoPick: 3 };
    expect(await changeRules(t, leagueId, rulesWith({ squad, draft }))).toBe(5);
    expect(await changeRules(t, leagueId, rulesWith({ squad, draft: { ...draft, pickSeconds: 60, timeoutsBeforeAutoPick: 1 } }))).toBe(5);
    await start();
    const startedAt = Date.now();

    expect(await read()).toMatchObject({ clock: { startsAt: startedAt, endsAt: startedAt + 60 * SECOND_MS } });
    expect(await readPanel()).toMatchObject({ pickSeconds: 60 });
    expect(await (await as(ANN)).query(api.draft.draftBoard.ofLeague, { leagueId })).toMatchObject({ pickSeconds: 60, yourAutoPick: { limit: 1 } });
  });
});
