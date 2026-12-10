import type { ComponentType } from "react";
import { createRoute } from "@tanstack/react-router";
import { AdminHeader } from "../admin/AdminHeader";
import { AdminPage } from "../admin/AdminPage";
import { AvailabilityTab } from "../admin/AvailabilityTab";
import { FeedbackTab } from "../admin/FeedbackTab";
import { FeedsPage } from "../admin/FeedsPage";
import { GuideTab } from "../admin/guideTab/GuideTab";
import { ADMIN_AVAILABILITY_PATH, ADMIN_FEEDBACK_PATH, ADMIN_FEEDS_PATH, ADMIN_GUIDE_PATH, ADMIN_PATH, ADMIN_SCORING_PATH } from "../admin/paths";
import { ADMIN_TITLE, availabilityTabWords, feedbackTabWords, feedsTabWords, guideTabWords, positionsTabWords, scoringTabWords } from "../admin/words";
import { ScoringTab } from "../scoring/ScoringPage";
import { adminOnly, leaguePagesRoute, titled, type ShellContext } from "./root";

// The admin's dashboard, under root.tsx's leaguePagesRoute with the league pages (leaguePages.tsx).

/** The seams of the admin's dashboard tabs. */
type AdminSeams = Pick<ShellContext, "admin" | "feedback" | "scoring" | "guide">;

/** A tab of the admin's dashboard at `path`, his alone, named `tab` in the browser tab: `Page` is
 *  given its seam, selected from the context so the tab re-renders only when that seam changes. */
function adminPage<Seam extends keyof AdminSeams, Path extends string>(path: Path, tab: string, seam: Seam, Page: ComponentType<{ seam: AdminSeams[Seam] }>) {
  const route = createRoute({
    getParentRoute: () => leaguePagesRoute,
    path,
    head: titled(`${tab}, ${ADMIN_TITLE}`),
    beforeLoad: adminOnly,
    component: function AdminTab() {
      const selected = route.useRouteContext({ select: (context) => context[seam] });
      return <Page seam={selected} />;
    },
  });
  return route;
}

const adminRoute = adminPage(ADMIN_PATH, positionsTabWords, "admin", AdminPage); // The admin's dashboard (#87)
// Its Scoring tab, the rules editor (S14.35)
const adminScoringRoute = adminPage(ADMIN_SCORING_PATH, scoringTabWords, "scoring", ({ seam }) => <ScoringTab seam={seam} header={<AdminHeader />} />);
const adminFeedsRoute = adminPage(ADMIN_FEEDS_PATH, feedsTabWords, "admin", FeedsPage); // Its feeds tab (#35)
const adminFeedbackRoute = adminPage(ADMIN_FEEDBACK_PATH, feedbackTabWords, "feedback", FeedbackTab); // Its Feedback tab (#357)
const adminAvailabilityRoute = adminPage(ADMIN_AVAILABILITY_PATH, availabilityTabWords, "admin", AvailabilityTab); // Its Availability tab (#1209)
const adminGuideRoute = adminPage(ADMIN_GUIDE_PATH, guideTabWords, "guide", GuideTab); // Its Guide tab (S23.13)

export const adminPagesChildren = [adminRoute, adminScoringRoute, adminFeedsRoute, adminFeedbackRoute, adminAvailabilityRoute, adminGuideRoute];
