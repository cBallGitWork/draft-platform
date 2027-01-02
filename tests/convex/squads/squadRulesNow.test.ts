import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { withSquadMaximum } from "../../../convex/rules/squadMaximums";
import { insertClubs } from "../../support/convex/footballRows.harness";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { changeEveryRules, NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { nameOf, passNextDeadline, SQUAD } from "../../support/convex/lineupSquad.harness";
import { teamSquadOf, tradesOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, noDraft, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// Squads are measured by the squad size the draft ran under from its start until the next deadline,
// though the rules in force still hold the old size then (S04.73; #4985): Ann's draft ran
// SQUAD.length rounds and she holds that many, while the rules in force say one fewer.

const DRAFTED = SQUAD.length;
let w: WaiverLeague;
beforeEach(async () => {
  w = await waiverLeague();
  let drafted: LeagueRules["squad"] | undefined;
  // No area minimums, so the size is the one limit a squad can break.
  await changeEveryRules(w.t, w.leagueId, (held) => {
    const rules = { ...held, squad: { ...held.squad, minimumByArea: NO_AREA_MINIMUMS } };
    drafted = withSquadMaximum(rules, DRAFTED).squad;
    return withSquadMaximum(rules, DRAFTED - 1);
  });
  await w.t.run(async (ctx) => {
    // My team's next matches name holdGameweeks' away club.
    await insertClubs(ctx, [{ clubId: 2, name: "Spurs", shortName: "TOT" }]);
    const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique())!;
    // Its rounds stay none, so the draft reads as over.
    await ctx.db.patch("drafts", draft._id, { started: { ...draft.started!, squad: drafted! } });
  });
  await w.runWaivers();
});

const ann = () => actingAs(w.t, ANN);
const annsWarnings = async () => (await (await ann()).query(api.squads.squads.squads, { leagueId: w.leagueId })).find(({ teamId }) => teamId === w.annsTeam)!.warnings;

describe("S04.73: after a draft, before the next deadline", () => {
  test("S04.73: Squad and Trades say the drafted size, with no warning", async () => {
    expect((await teamSquadOf(await ann(), w.leagueId)).squadMaximum).toBe(DRAFTED);
    expect((await tradesOf(await ann(), w.leagueId)).squadMaximum).toBe(DRAFTED);
    expect(await annsWarnings()).toEqual([]);
  });

  test("S04.73: a full squad can swap one man for another, and can't sign one more", async () => {
    await expectRefused(w.pickUp(ANN, SAKA), `Your squad is full. Drop someone to sign ${nameOf(SAKA)}.`); // one-home-ok: pins the exact words a manager reads
    await w.pickUp(ANN, SAKA, ANNS_FIRST_DROP);
    expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.annsTeam });
  });
});

describe("S03.11: the rules in force measure squads", () => {
  test("S03.11: a league that changed its size with no draft", async () => {
    await noDraft(w.t, w.leagueId);
    expect((await teamSquadOf(await ann(), w.leagueId)).squadMaximum).toBe(DRAFTED - 1);
    expect(await annsWarnings()).not.toEqual([]);
  });

  test("S03.11: once a deadline passes after the draft", async () => {
    await passNextDeadline(w.t);
    expect((await tradesOf(await ann(), w.leagueId)).squadMaximum).toBe(DRAFTED - 1);
  });
});
