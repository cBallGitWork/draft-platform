import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { UP_NEXT_SUBJECT as UP_NEXT } from "../../../convex/mail/draftLetterWords";
import { draftSteps, FIRST_PICK_MS, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { type TestConvex, ANN, BOB, OUTSIDER as FAY, TEAM_2, addManager, freshLeague, lettersAsRead } from "../../support/convex/leagues.harness";

// "You're up next" for a manager who takes over a team whose pick is on the clock (spec/04, Mail
// and Auto-pick; #4210): nobody was told, as the team had no manager, so he is told as he takes it
// over, once, with no deadline while the draft is paused. Two teams snake over two rounds: Ann has
// picks 1 and 4, Bob's team, which Fay takes over, 2 and 3.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

const MIDS = [101, 102, 103, 104].map((code) => midfielder(code));
const [A1] = MIDS.map(({ playerId }) => playerId);

const { as, start, pick, pass, pause, resume, setSquadSize } = draftSteps(() => ({ t, leagueId }));
const bobLeaves = async () => (await as(BOB)).mutation(api.leagues.teamLeaving.leave, { leagueId });
const fayTakesOver = () => addManager(t, leagueId, FAY, teams[1]);
const upNextTo = async (email: string) => (await lettersAsRead(t)).filter(({ to, subject }) => to === email && subject === UP_NEXT);

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, MIDS);
  });
  await setSquadSize(2);
});

describe("taking over a team on the clock (S04.14) sends you're up next", () => {
  test("S04.14: Bob leaves in a pause with his pick on the clock; Fay takes over and is told once, with no deadline", async () => {
    await start();
    await pick(ANN, A1);
    await pass(PICK_GAP_MS);
    await pause();
    await bobLeaves();

    await fayTakesOver();
    const told = await upNextTo(FAY);
    expect(told).toHaveLength(1);
    expect(told[0].body).toContain(`${TEAM_2}: round 1, pick 2`);
    expect(told[0].body).toContain("your clock starts when it resumes");

    await resume();
    await pass(FIRST_PICK_MS - 1);
    expect(await upNextTo(FAY)).toHaveLength(1);
  });

  test("S04.14: taking over a team whose pick isn't on the clock sends none", async () => {
    await start();
    await bobLeaves();

    await fayTakesOver();
    expect(await upNextTo(FAY)).toEqual([]);
  });
});
