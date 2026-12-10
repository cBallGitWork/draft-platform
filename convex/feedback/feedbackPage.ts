// The page a feedback report names (S15.15), pure, so the Feedback link and `send` read the same
// rule. Reports are copied to the public repository (S15.16), so no secret an address can hold
// goes with them (S15.17): an invite link's token, or a sign-in link's code or invite.

import { JOIN_PATH } from "../joining/joiningShared";
import { appPathOrNone } from "../signIn/nextPath";
import { FEEDBACK_PAGE_MAX } from "./feedbackLimits";

/** The search params that carry a secret: a sign-in link's code, and the invite a sign-in leads
 *  back to (src/signIn/paths.ts). */
const SECRET_PARAMS = ["code", "join"];

/** `address` as a report keeps it: an address in this app, without its hash or any secret, cut to
 *  FEEDBACK_PAGE_MAX; anything else (another site, not a string, nothing) gives undefined. */
export function reportedPage(address: unknown): string | undefined {
  const app = appPathOrNone(address);
  if (!app) return undefined;
  const [pathAndQuery] = app.split("#");
  const [path, query = ""] = pathAndQuery.split(/\?(.*)/s);
  const search = new URLSearchParams(query);
  for (const param of SECRET_PARAMS) search.delete(param);
  const kept = path.startsWith(`${JOIN_PATH}/`) ? JOIN_PATH : path;
  const rest = search.toString();
  return (rest ? `${kept}?${rest}` : kept).slice(0, FEEDBACK_PAGE_MAX);
}
