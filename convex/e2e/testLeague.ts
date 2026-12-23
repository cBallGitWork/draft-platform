import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { putOnAutoPick } from "../draft/autoPickSwitch";
import { draftOf } from "../draft/draftRow";
import { switchAutoTeamOn } from "../lineup/autoTeam";
import { teamsOf } from "../shared/leagueAccess";
import { LOCALE, LONDON_ZONE, partOf, TIME_PARTS, twelveHourOfParts } from "../shared/moments";
import { botEmail, isTestManager } from "../shared/testManagers";
import { adminEmail } from "../signIn/allowedEmails";
import { openedUser, seededLeague, seedTag } from "./seed";

// Test mode's test league (spec/20 S20.27; #3087): the admin's own team, with him as commissioner,
// and nine bots. Each bot is on auto-pick, so the draft waits only on the admin (draft/draftPicks.ts
// `placePick`), and on the auto team, so he has a lineup every week and is offered no trades.

/** Each bot's name, which his email starts with, so he shows as it. */
const BOT_NAMES = ["alex", "sam", "jamie", "chris", "robin", "lee", "charlie", "max", "frankie"];
export const TEST_LEAGUE_BOTS = BOT_NAMES.length;

const SEEDED_AT = new Intl.DateTimeFormat(LOCALE, { timeZone: LONDON_ZONE, day: "numeric", month: "short", ...TIME_PARTS });

/** "Test league 23 Dec, 5.05pm", UK time, so two are told apart. */
function testLeagueName(at: number): string {
  const parts = SEEDED_AT.formatToParts(at);
  return `Test league ${partOf(parts, "day")} ${partOf(parts, "month")}, ${twelveHourOfParts(parts)}`;
}

/** Makes a test league and its bots, who have each opened a sign-in link, so nobody is emailed. */
export async function seedTestLeague(ctx: MutationCtx): Promise<{ leagueId: Id<"leagues">; name: string }> {
  const tag = seedTag();
  const bots = BOT_NAMES.map((name) => botEmail(name, tag));
  for (const email of bots) await openedUser(ctx, email);
  const admin = adminEmail();
  const name = testLeagueName(Date.now());
  const leagueId = await seededLeague(ctx, { leagueName: name, maxTeams: TEST_LEAGUE_BOTS + 1, commissioner: admin, managers: [admin, ...bots] });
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
