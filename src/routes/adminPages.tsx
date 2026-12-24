import type { ComponentType } from "react";
import { createRoute } from "@tanstack/react-router";
import { AdminHeader } from "../admin/AdminHeader";
import { PositionsTab } from "../admin/positionsTab/PositionsTab";
import { AvailabilityTab } from "../admin/AvailabilityTab";
import { ClubsTab } from "../admin/clubsTab/ClubsTab";
import { DubiousGoalsTab } from "../admin/dubiousGoalsTab/DubiousGoalsTab";
import { FeedbackTab } from "../admin/FeedbackTab";
import { FeedsTab } from "../admin/feedsTab/FeedsTab";
import { GuideTab } from "../admin/guideTab/GuideTab";
import { MatchesTab } from "../admin/matchesTab/MatchesTab";
import {
  ADMIN_AVAILABILITY_PATH,
  ADMIN_CLUBS_PATH,
  ADMIN_DUBIOUS_GOALS_PATH,
  ADMIN_FEEDBACK_PATH,
  ADMIN_FEEDS_PATH,
  ADMIN_GUIDE_PATH,
  ADMIN_MATCHES_PATH,
  ADMIN_PATH,
  ADMIN_SCORING_PATH,
  ADMIN_SETTINGS_PATH,
  ADMIN_TEST_PATH,
} from "../admin/paths";
import { SettingsTab } from "../admin/settingsTab/SettingsTab";
import { TestTab } from "../admin/testTab/TestTab";
import {
  ADMIN_TITLE,
  availabilityTabWords,
  clubsTabWords,
  dubiousGoalsTabWords,
  feedbackTabWords,
  feedsTabWords,
  guideTabWords,
  matchesTabWords,
  positionsTabWords,
  scoringTabWords,
  settingsTabWords,
  testTabWords,
} from "../admin/words";
import { ScoringTab } from "../scoring/ScoringPage";
import { PAGE_STACK } from "../ui/Panel";
import { adminOnly, leaguePagesRoute, titled, type ShellContext } from "./root";

// The admin's dashboard, under root.tsx's leaguePagesRoute with the league pages (leaguePages.tsx).

/** The seams of the admin's dashboard tabs. */
type AdminSeams = Pick<ShellContext, "admin" | "feedback" | "scoring" | "guide">;

/** A tab of the admin's dashboard at `path`, his alone, named `tab` in the browser tab: `Page` is
 *  given its seam, selected from the context so the tab re-renders only when that seam changes, under
 *  the dashboard's title plate and tabs. */
function adminPage<Seam extends keyof AdminSeams, Path extends string>(path: Path, tab: string, seam: Seam, Page: ComponentType<{ seam: AdminSeams[Seam] }>) {
  const route = createRoute({
    getParentRoute: () => leaguePagesRoute,
    path,
    head: titled(`${tab}, ${ADMIN_TITLE}`),
    beforeLoad: adminOnly,
    component: function AdminTab() {
      const selected = route.useRouteContext({ select: (context) => context[seam] });
      const admin = route.useRouteContext({ select: (context) => context.admin });
      return (
        <div className={PAGE_STACK}>
          <AdminHeader seam={admin} />
          <Page seam={selected} />
        </div>
      );
    },
  });
  return route;
}

const adminRoute = adminPage(ADMIN_PATH, positionsTabWords, "admin", PositionsTab); // The admin's dashboard (#87)
const adminDubiousGoalsRoute = adminPage(ADMIN_DUBIOUS_GOALS_PATH, dubiousGoalsTabWords, "admin", DubiousGoalsTab); // Its Dubious goals tab (#2814)
// Its Scoring tab, the rules editor (S14.35)
const adminScoringRoute = adminPage(ADMIN_SCORING_PATH, scoringTabWords, "scoring", ScoringTab);
const adminFeedsRoute = adminPage(ADMIN_FEEDS_PATH, feedsTabWords, "admin", FeedsTab); // Its feeds tab (#35)
const adminFeedbackRoute = adminPage(ADMIN_FEEDBACK_PATH, feedbackTabWords, "feedback", FeedbackTab); // Its Feedback tab (#357)
const adminAvailabilityRoute = adminPage(ADMIN_AVAILABILITY_PATH, availabilityTabWords, "admin", AvailabilityTab); // Its Availability tab (#1209)
const adminGuideRoute = adminPage(ADMIN_GUIDE_PATH, guideTabWords, "guide", GuideTab); // Its Guide tab (S23.13)
// Its Clubs, Matches and Settings tabs (#2271), and staging's Test tab (S20.25)
const adminClubsRoute = adminPage(ADMIN_CLUBS_PATH, clubsTabWords, "admin", ClubsTab);
const adminMatchesRoute = adminPage(ADMIN_MATCHES_PATH, matchesTabWords, "admin", MatchesTab);
const adminSettingsRoute = adminPage(ADMIN_SETTINGS_PATH, settingsTabWords, "admin", SettingsTab);
const adminTestRoute = adminPage(ADMIN_TEST_PATH, testTabWords, "admin", TestTab);

export const adminPagesChildren = [
  adminRoute,
  adminClubsRoute,
  adminMatchesRoute,
  adminDubiousGoalsRoute,
  adminScoringRoute,
  adminFeedsRoute,
  adminFeedbackRoute,
  adminAvailabilityRoute,
  adminGuideRoute,
  adminSettingsRoute,
  adminTestRoute,
];
