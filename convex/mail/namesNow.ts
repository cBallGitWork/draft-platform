import type { QueryCtx } from "../_generated/server";
import { isAdmin } from "../shared/leagueAccess";
import { nameOf } from "../signIn/displayName";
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

/** `email`'s name in `names`, which `namesOf` read for everyone it is asked about. */
export function nameIn(names: ReadonlyMap<string, string>, email: string): string {
  const name = names.get(email);
  if (name === undefined) throw new Error(`No display name was read for ${email}`);
  return name;
}
