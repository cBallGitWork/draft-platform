import { createRoute } from "@tanstack/react-router";
import { FeedbackPage } from "../feedback/FeedbackPage";
import { FEEDBACK_PATH, feedbackSearchOf } from "../feedback/paths";
import { FEEDBACK_TITLE } from "../feedback/words";
import { GuidePage } from "../guide/GuidePage";
import { GUIDE_PATH, guideSearchOf } from "../guide/paths";
import { GUIDE_TITLE } from "../guide/words";
import { currentLeagueOf } from "../leagues/access";
import { PatchNotesPage } from "../patches/PatchNotesPage";
import { PATCH_NOTES_PATH } from "../patches/paths";
import { PATCH_NOTES_TITLE } from "../patches/words";
import { leaguePagesRoute, titled } from "./root";

// The site's own pages, under root.tsx's leaguePagesRoute with the league pages (leaguePages.tsx):
// the same for anyone signed in, in a league or not.

// Feedback to the admin (#357), from the top bar's link on either frame.
const feedbackRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: FEEDBACK_PATH,
  head: titled(FEEDBACK_TITLE),
  validateSearch: feedbackSearchOf,
  component: function Feedback() {
    return (
      <FeedbackPage
        send={feedbackRoute.useRouteContext({ select: (context) => context.feedback.send })}
        page={feedbackRoute.useSearch({ select: (search) => search.page })}
      />
    );
  },
});

// The Guide (spec/23), from the top bar's link on either frame (S23.3, S23.4).
const guideRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: GUIDE_PATH,
  head: titled(GUIDE_TITLE),
  validateSearch: guideSearchOf,
  component: function Guide() {
    const { guide, session } = guideRoute.useRouteContext();
    return <GuidePage seam={guide} search={guideRoute.useSearch()} leagueId={currentLeagueOf(session)?.leagueId ?? null} />;
  },
});

// The patch notes (#356), from the banner's link and Player scoring's.
const patchNotesRoute = createRoute({
  getParentRoute: () => leaguePagesRoute,
  path: PATCH_NOTES_PATH,
  head: titled(PATCH_NOTES_TITLE),
  component: function PatchNotes() {
    return <PatchNotesPage seam={patchNotesRoute.useRouteContext({ select: (context) => context.patches })} />;
  },
});

export const sitePagesChildren = [feedbackRoute, guideRoute, patchNotesRoute];
