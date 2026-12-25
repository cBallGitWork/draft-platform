import type { Id } from "../../convex/_generated/dataModel";
import { JOIN_PATH } from "../../convex/joining/joiningShared";
import { leaguePage } from "../leagues/paths";
import { idOf } from "../shared/search";

/** A league's invites and join requests, for its runners. */
export const { route: INVITES_ROUTE, path: invitesPath } = leaguePage("invites");

/** The invites page's search: the team with no manager an invite is first set to, or none. */
export type InvitesSearch = { team?: Id<"teams"> };

/** A link's `to` and `search` for inviting a manager to a team, at `to`, the page's address in the
 *  Commissioner section or a league's own (`invitesPath`). */
export const inviteToTeam = (to: string, team: Id<"teams">) => ({ to, search: { team } satisfies InvitesSearch });

/** The search as the address holds it, anything else dropped. */
export const invitesSearchOf = ({ team }: Record<string, unknown>): InvitesSearch => ({ team: idOf<"teams">(team) });

/** A league's invite link (convex/joining/joiningShared.ts). */
export const JOIN_ROUTE = `${JOIN_PATH}/$token`;

/** The invite link's token, when this address is one. */
export function joinTokenAt(pathname: string): string | null {
  const [, first, token, ...rest] = pathname.split("/");
  return `/${first}` === JOIN_PATH && token && rest.length === 0 ? token : null;
}
