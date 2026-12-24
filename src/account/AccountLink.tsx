import { Link } from "@tanstack/react-router";
import { TOP_BAR_LINK } from "../ui/Panel";
import { ACCOUNT_PATH } from "./paths";
import { accountLinkWords } from "./words";

/** The top bar's Account link, beside Sign out, on either signed-in frame (spec/25 S25.1), underlined
 *  while the page is open, as the Guide's is. */
export function AccountLink() {
  return (
    <Link to={ACCOUNT_PATH} className={`${TOP_BAR_LINK} data-[status=active]:shadow-tab-active`}>
      {accountLinkWords}
    </Link>
  );
}
