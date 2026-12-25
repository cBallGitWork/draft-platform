import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { isAdmin } from "../shared/leagueAccess";
import { managerNamesOf, nameOf } from "../shared/displayNames";
import { peopleIn } from "./letterMoments";
import { adminByline } from "./letterWords";

// People named as they are called now, not when what names them was filed, so a display name
// changed later shows everywhere, old letters included (spec/25 S25.13).

/** How a screen names whoever did something, as they are called now: the admin by `adminByline`,
 *  anyone else by their display name (S16.11, S25.13). */
export async function bylineNow(ctx: QueryCtx, email: string): Promise<string> {
  return isAdmin(email) ? adminByline : nameOf(ctx, email);
}

/** What each of `emails` is called now, by email: by `nameOf`, or by `bylineNow`. */
export async function namesOf(ctx: QueryCtx, emails: Iterable<string>, name = nameOf): Promise<Map<string, string>> {
  return new Map(await Promise.all([...new Set(emails)].map(async (email) => [email, await name(ctx, email)] as const)));
}

/** What `rows` call each person they name, each who wrote or sent one, and each team that sent
 *  one with its manager, as they are called now (S25.12, S25.13). */
export async function namesIn(ctx: QueryCtx, rows: readonly Doc<"letters">[]): Promise<LetterNames> {
  const writers = rows.flatMap((row) => (row.sender !== undefined && "runner" in row.sender ? [row.sender.runner] : row.from === undefined ? [] : [row.from]));
  const teamIds = new Set(rows.flatMap((row) => (row.sender !== undefined && "team" in row.sender ? [row.sender.team] : [])));
  const teams = (await Promise.all([...teamIds].map((teamId) => ctx.db.get("teams", teamId)))).flatMap((team) => (team === null ? [] : [team]));
  const managers = await managerNamesOf(ctx, teams);
  const teamNames = new Map(teams.map((team) => [team._id, { name: team.name, manager: managers.get(team._id) ?? null }] as const));
  return { named: await namesOf(ctx, rows.flatMap(peopleIn)), bylines: await namesOf(ctx, writers, bylineNow), teams: teamNames };
}
export type LetterNames = { named: ReadonlyMap<string, string>; bylines: ReadonlyMap<string, string>; teams: ReadonlyMap<Id<"teams">, SendingTeam> };
/** A team that sent a letter, as it is called now, and its manager's display name (S25.12). */
type SendingTeam = { name: string; manager: string | null };