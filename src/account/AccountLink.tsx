import { Link } from "@tanstack/react-router";
import { ACCOUNT_PATH } from "./paths";
import { accountLinkWords } from "./words";

/** The top bar's Account link, beside Sign out, on either signed-in frame (spec/25 S25.1). */
export function AccountLink() {
  return (
    <Link to={ACCOUNT_PATH} className="flex min-h-tap items-center px-4 text-lead">
      {accountLinkWords}
    </Link>
  );
}
