// The address a visitor asked for before signing in, which their sign-in link leads back to
// (UI-063, UI-064): pure, so the sign-in page and the link's ask read the same rule.

import { JOIN_PATH } from "../joining/joiningShared";

/** The search params a sign-in link's address carries a secret in: Convex Auth's code, and the
 *  invite a sign-in leads back to (src/signIn/paths.ts). */
const SECRET_PARAMS = ["code", "join"];

/** `path` when it is an address in this app (one leading slash, never "//" or "/\", which a browser
 *  reads as another site, and no control character or space: a browser drops tabs and line breaks,
 *  so "/\t/x" reads as "//x"), else undefined. */
export function appPathOrNone(path: unknown): string | undefined {
  return typeof path === "string" && /^\/(?![/\\])[^\x00-\x20\x7f]*$/.test(path) ? path : undefined;
}

/** `path` as `appPathOrNone` keeps it, without its hash or any secret it holds: an invite link's
 *  token (the address is cut to JOIN_PATH) and a sign-in link's code or invite. For an address
 *  that leaves the site, such as a feedback report's page (S15.17). */
export function appPathWithoutSecrets(path: unknown): string | undefined {
  const app = appPathOrNone(path);
  if (!app) return undefined;
  const [pathAndQuery] = app.split("#");
  const [pathname, query = ""] = pathAndQuery.split(/\?(.*)/s);
  const search = new URLSearchParams(query);
  for (const param of SECRET_PARAMS) search.delete(param);
  const kept = pathname.startsWith(`${JOIN_PATH}/`) ? JOIN_PATH : pathname;
  const rest = search.toString();
  return rest ? `${kept}?${rest}` : kept;
}
