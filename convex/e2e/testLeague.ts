import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { putOnAutoPick } from "../draft/autoPickSwitch";
import { draftOf } from "../draft/draftRow";
import { switchAutoTeamOn } from "../lineup/autoTeam";
import { teamsOf } from "../shared/leagueAccess";
import { LOCALE, LONDON_ZONE, partOf, TIME_PARTS, twelveHourOfParts } from "../shared/moments";
import { botEmail, isTestManager } from "../shared/testManagers";
import { MINUTE_MS } from "../shared/time";
import { adminEmail } from "../signIn/allowedEmails";
import { openedUser, seededLeague, seedTag } from "./seed";
import { BOT_NAMES, TEST_LEAGUE_TEAMS } from "./testLeagueLimits";

// Test mode's test league (spec/20 S20.27; #3087): the admin's own team, with him as commissioner,
// and seven bots. Each bot is on auto-pick, so the draft waits only on the admin (draft/draftPicks.ts
// `placePick`), and on the auto team, so he has a lineup every week and is offered no trades.

const SEEDED_AT = new Intl.DateTimeFormat(LOCALE, { timeZone: LONDON_ZONE, day: "numeric", month: "short", ...TIME_PARTS });

/** "Test league 23 Dec, 5.05pm", UK time, and "Test league 23 Dec, 5.05pm 2" for the next `admin`
 *  seeds in that minute, so two are told apart. */
async function testLeagueName(ctx: QueryCtx, admin: string): Promise<string> {
  const now = Date.now();
  const parts = SEEDED_AT.formatToParts(now);
  const name = `Test league ${partOf(parts, "day")} ${partOf(parts, "month")}, ${twelveHourOfParts(parts)}`;
  const thisMinute = await ctx.db
    .query("leagues")
    .withIndex("by_commissionerEmail", (q) => q.eq("commissionerEmail", admin).gte("_creationTime", now - (now % MINUTE_MS)))
    .collect();
  const seeded = thisMinute.filter((league) => league.name.startsWith(name)).length;
  return seeded === 0 ? name : `${name} ${seeded + 1}`;
}

/** Makes a test league and its bots, who have each opened a sign-in link, so nobody is emailed. */
export async function seedTestLeague(ctx: MutationCtx): Promise<{ leagueId: Id<"leagues">; name: string }> {
  const tag = seedTag();
  const bots = BOT_NAMES.map((name) => botEmail(name, tag));
  for (const email of bots) await openedUser(ctx, email);
  const admin = adminEmail();
  const name = await testLeagueName(ctx, admin);
  const leagueId = await seededLeague(ctx, { leagueName: name, maxTeams: TEST_LEAGUE_TEAMS, commissioner: admin, managers: [admin, ...bots] });
  await botsOnAutoPick(ctx, leagueId);
  for (const { team, email } of await botsOf(ctx, leagueId)) await switchAutoTeamOn(ctx, team, email);
  return { leagueId, name };
}

/** The league's bots: each one's team and his email. */
export async function botsOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  return (await teamsOf(ctx, leagueId)).flatMap((team) => (team.managerEmail !== undefined && isTestManager(team.managerEmail) ? [{ team, email: team.managerEmail }] : []));
}

/** Every bot of the league is on auto-pick, as if he had turned it on himself: as it is seeded, and
 *  again once a reset has cleared its draft (resetDraft.ts). A league with no bots is left alone. */
export async function botsOnAutoPick(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  for (const { team } of await botsOf(ctx, leagueId)) await putOnAutoPick(ctx, leagueId, await draftOf(ctx, leagueId), team);
}
