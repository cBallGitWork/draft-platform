import { PageSection } from "../ui/Panel";
import { PlateTabLink, PlateTabLinks } from "../ui/PlateTabs";
import { CountBadge } from "../ui/SectionTabs";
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
} from "./paths";
import { needsYou } from "./feedsTab/needsYou";
import { waitingRows } from "./positionsTab/waitingRows";
import type { AdminSeam, FeedsReport, MatchMarks, PositionsQueue } from "./seam";
import {
  ADMIN_TITLE,
  adminTabsLabel,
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
  tabWaitingLabel,
  testTabWords,
} from "./words";

/** What the tabs count, each undefined while it loads. */
type Held = { queue: PositionsQueue | undefined; feeds: FeedsReport | undefined; dubiousGoals: number | undefined; matchMarks: MatchMarks | undefined };
type Tab = { path: string; label: string; waiting?: (held: Held) => number | undefined };

/** The dashboard's tabs, each with how many wait for him there. */
const TABS: readonly Tab[] = [
  {
    path: ADMIN_PATH,
    label: positionsTabWords,
    waiting: ({ queue }) => queue && waitingRows(queue).length,
  },
  { path: ADMIN_CLUBS_PATH, label: clubsTabWords, waiting: ({ queue }) => queue?.clubs.filter((club) => club.colours === null).length },
  { path: ADMIN_MATCHES_PATH, label: matchesTabWords, waiting: ({ matchMarks }) => matchMarks && matchMarks.total.noStats + matchMarks.total.newer },
  { path: ADMIN_DUBIOUS_GOALS_PATH, label: dubiousGoalsTabWords, waiting: ({ dubiousGoals }) => dubiousGoals },
  { path: ADMIN_SCORING_PATH, label: scoringTabWords },
  { path: ADMIN_FEEDS_PATH, label: feedsTabWords, waiting: ({ feeds }) => feeds?.feeds.filter(({ state }) => needsYou(state)).length },
  { path: ADMIN_FEEDBACK_PATH, label: feedbackTabWords },
  { path: ADMIN_AVAILABILITY_PATH, label: availabilityTabWords },
  { path: ADMIN_GUIDE_PATH, label: guideTabWords },
  { path: ADMIN_SETTINGS_PATH, label: settingsTabWords },
];
/** On staging only (spec/20 S20.25). */
const TEST_TAB: Tab = { path: ADMIN_TEST_PATH, label: testTabWords };

/** The dashboard's title plate over each of its tabs (routes/adminPages.tsx), the tabs on it with
 *  what waits on each (the approved admin pictures). Each has its own address. */
export function AdminHeader({ seam }: { seam: AdminSeam }) {
  const held = { queue: seam.useQueue(), feeds: seam.useFeeds(), dubiousGoals: seam.dubiousGoals.useWaitingCount(), matchMarks: seam.useMatchMarks() };
  const tabs = seam.useTestModeOn() === true ? [...TABS, TEST_TAB] : TABS;
  return (
    <PageSection
      title={ADMIN_TITLE}
      aside={
        <PlateTabLinks label={adminTabsLabel}>
          {tabs.map(({ path, label, waiting }) => {
            const count = waiting?.(held) ?? 0;
            return (
              <PlateTabLink key={path} path={path} label={count > 0 ? tabWaitingLabel(label, count) : undefined}>
                {label}
                {count > 0 && <CountBadge>{count}</CountBadge>}
              </PlateTabLink>
            );
          })}
        </PlateTabLinks>
      }
    />
  );
}
