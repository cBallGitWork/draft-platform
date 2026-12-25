import { Link } from "@tanstack/react-router";
import type { NextStep } from "./topBarState";
import { TOP_BAR_GIVES } from "../../ui/Panel";
import { continueLabel, nothingNeedsYouWords } from "../words";

const placementClasses = `lg:basis-bar-job ${TOP_BAR_GIVES}`;

/** The top bar's button: the next job that needs the manager, named ("3 unread", "Set line-up"),
 *  and going to it; or a plain "Nothing to do". On the desk a long job, such as a letter's subject, is
 *  given two lines before it is cut, whole on hover. */
export function Continue({ next }: { next: NextStep | null }) {
  if (!next) {
    return (
      <span className="flex min-h-tap items-center border border-muted px-4 text-lead font-semibold whitespace-nowrap text-soft">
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
      <span title={next.job} className="lg:line-clamp-2 lg:text-center lg:leading-tight">
        {next.job}
      </span>
    </Link>
  );
}
