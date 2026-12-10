import { Link } from "@tanstack/react-router";
import { GUIDE_PATH } from "./paths";
import { guideLinkWords } from "./words";

/** The top bar's Guide link, beside Feedback, on either signed-in frame, underlined while the
 *  Guide is open (spec/23 S23.3). */
export function GuideLink() {
  return (
    <Link to={GUIDE_PATH} className="flex min-h-tap items-center px-4 text-lead data-[status=active]:shadow-tab-active">
      {guideLinkWords}
    </Link>
  );
}
