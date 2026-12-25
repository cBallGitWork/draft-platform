import { Link } from "@tanstack/react-router";
import type { NextStep } from "./topBarState";
import { TOP_BAR_GIVES } from "../../ui/Panel";
import { continueLabel, nothingNeedsYouWords } from "../words";

/** 32px and inset in the bar on the desk, as every approved picture draws it. */
const IN_BAR = "lg:mx-2 lg:min-h-filter lg:self-center lg:text-lead";
const placementClasses = `lg:basis-bar-job ${TOP_BAR_GIVES} ${IN_BAR}`;

/** The top bar's button: the next job that needs the manager, named ("3 unread", "Set line-up"),
 *  and going to it; or a plain "Nothing to do". On the desk a long job, such as a letter's subject, is
 *  cut to the button's one line, whole on hover. */
export function Continue({ next }: { next: NextStep | null }) {
  if (!next) {
    return (
      <span className={`flex min-h-tap items-center border border-muted px-4 text-lead font-semibold whitespace-nowrap text-soft ${IN_BAR}`}>
        {nothingNeedsYouWords}
      </span>
    );
  }
  return (
    <Link
      to={next.path}
      search={next.search}
      aria-label={continueLabel(next.job, next.place)}
      className={`action ${placementClasses}`}
    >
      <span title={next.job} className="lg:truncate">
        {next.job}
      </span>
    </Link>
  );
}
