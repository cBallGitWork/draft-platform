import { EMAIL_CHANGE_PARAM } from "../../convex/signIn/nextPath";
import { textOf } from "../shared/search";

/** A manager's own Account page, from the top bar beside Sign out (spec/25 S25.1). */
export const ACCOUNT_PATH = "/account";

/** The Account page's search: the token of a change-email link it was opened from (S25.6). */
export type AccountSearch = { [EMAIL_CHANGE_PARAM]?: string };

export function accountSearchOf(search: Record<string, unknown>): AccountSearch {
  const token = textOf(search[EMAIL_CHANGE_PARAM]);
  return token === undefined ? {} : { [EMAIL_CHANGE_PARAM]: token };
}
