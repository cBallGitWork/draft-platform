import { PageSection } from "../ui/Panel";
import { PlateTabLink, PlateTabLinks } from "../ui/PlateTabs";
import { CountBadge } from "../ui/SectionTabs";
import {
  ADMIN_AVAILABILITY_PATH,
  ADMIN_CLUBS_PATH,
  ADMIN_FEEDBACK_PATH,
  ADMIN_FEEDS_PATH,
  ADMIN_GUIDE_PATH,
  ADMIN_MATCHES_PATH,
  ADMIN_PATH,
  ADMIN_SCORING_PATH,
  ADMIN_SETTINGS_PATH,
  ADMIN_TEST_PATH,
} from "./paths";
import type { AdminSeam, PositionsQueue } from "./seam";
import {
  ADMIN_TITLE,
  adminTabsLabel,
  availabilityTabWords,
  clubsTabWords,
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

type Tab = { path: string; label: string; waiting?: (queue: PositionsQueue) => number };

/** The dashboard's tabs, each with how many in the queue wait for him there. */
const TABS: readonly Tab[] = [
  {
    path: ADMIN_PATH,
    label: positionsTabWords,
    waiting: ({ newSignings, waiting, flagged, removed }) => newSignings.length + waiting.length + flagged.length + removed.length,
  },
  { path: ADMIN_CLUBS_PATH, label: clubsTabWords, waiting: ({ clubs }) => clubs.filter((club) => club.colours === null).length },
  { path: ADMIN_MATCHES_PATH, label: matchesTabWords },
  { path: ADMIN_SCORING_PATH, label: scoringTabWords },
  { path: ADMIN_FEEDS_PATH, label: feedsTabWords },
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
  const queue = seam.useQueue();
  const tabs = seam.useTestModeOn() === true ? [...TABS, TEST_TAB] : TABS;
  return (
    <PageSection
      title={ADMIN_TITLE}
      aside={
        <PlateTabLinks label={adminTabsLabel}>
          {tabs.map(({ path, label, waiting }) => {
            const count = queue === undefined ? 0 : (waiting?.(queue) ?? 0);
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
