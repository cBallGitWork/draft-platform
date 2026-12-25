import { Outlet, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { AuthActions } from "../signIn/seam";
import { AccountLink } from "../account/AccountLink";
import { FeedbackLink } from "../feedback/FeedbackPage";
import { GuideLink } from "../guide/GuideLink";
import { Continue } from "./topBar/Continue";
import { MAIL_PATH, menuPathBesides, MY_TEAM_TRANSACTIONS_PATH, sectionAt, sectionsWith, type Section } from "./menu";
import { figureWords } from "../shared/words";
import { MainMenu, MenuTab } from "./topBar/MenuTab";
import { PAGE_MAIN, TOP_BAR, TOP_BAR_LINK, TOP_BAR_ROW } from "../ui/Panel";
import { PageTabsProvider } from "../ui/pageTabs";
import { PLATE_TABS, PlateTabLink } from "../ui/PlateTabs";
import { ProductName } from "./topBar/ProductName";
import { SignOut } from "./topBar/SignOut";
import type { TopBarState } from "./topBar/topBarState";
import { CountBadge, SECTION_TABS, SectionTab } from "../ui/SectionTabs";
import { pendingClaimsTabLabel, sectionTabsLabel } from "./words";

/** The signed-in frame: the top menu with the league it is in, Continue, Guide, Feedback, Account and
 *  Sign out, the banner, if one shows, and the page, handed the active section's tabs for its title
 *  plate to place (ui/pageTabs.tsx). The menu holds the draft room while `draftInMenu`, the
 *  Commissioner section while `runsLeague`, and, last, the league's `rules` while the app is in one
 *  (S03.12). */
export function AppFrame({
  topBar,
  onSignOut,
  leagueSwitcher,
  banner,
  draftInMenu,
  runsLeague = false,
  rules,
}: {
  topBar: TopBarState;
  onSignOut: AuthActions["signOut"];
  leagueSwitcher: ReactNode;
  banner: ReactNode;
  draftInMenu: boolean;
  /** Whether the person runs the league the app is in, so the menu holds the Commissioner section (S12.18). */
  runsLeague?: boolean;
  rules: { path: string; label: string } | null;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const section = sectionAt(pathname);
  const inPlate = section?.tabsInPlate === true;
  /** Under a title plate with its tabs below it, the banner sits between the two. */
  const underPlate = section !== undefined && section.tabs.length > 0 && !inPlate;
  const tabs = section && section.tabs.length > 0 ? <SectionTabs tabs={section.tabs} inPlate={inPlate} pendingClaims={topBar.pendingClaims ?? 0} /> : null;

  return (
    <>
      <header className={`${TOP_BAR_ROW} ${TOP_BAR}`}>
        <ProductName />
        {leagueSwitcher}
        <MainMenu>
          {sectionsWith(draftInMenu, runsLeague).map((section) => (
            <MenuTab
              key={section.path}
              path={section.path}
              label={section.label}
              unreadMail={section.path === MAIL_PATH ? topBar.unreadMail : 0}
              current={section.path === menuPathBesides(pathname)}
            />
          ))}
          {rules && <MenuTab path={rules.path} label={rules.label} />}
        </MainMenu>
        <span className="grow" />
        <Continue next={topBar.next} />
        <GuideLink />
        <FeedbackLink />
        <AccountLink />
        <SignOut onSignOut={onSignOut} className={TOP_BAR_LINK} />
      </header>
      <main className={PAGE_MAIN}>
        {!underPlate && banner}
        <PageTabsProvider held={tabs && { tabs, inPlate, banner: underPlate ? banner : undefined }}>
          <Outlet />
        </PageTabsProvider>
      </main>
    </>
  );
}

/** A section's tabs, in its pages' title plate or in a row under it, each its own address. My
 *  team's Transactions tab counts the manager's pending claims (#1200). */
function SectionTabs({ tabs, inPlate, pendingClaims }: { tabs: Section["tabs"]; inPlate: boolean; pendingClaims: number }) {
  const Tab = inPlate ? PlateTabLink : SectionTab;
  return (
    <nav aria-label={sectionTabsLabel} className={inPlate ? PLATE_TABS : SECTION_TABS}>
      {tabs.map((tab) => {
        const count = tab.path === MY_TEAM_TRANSACTIONS_PATH ? pendingClaims : 0;
        return (
          <Tab key={tab.path} path={tab.path} label={count > 0 ? pendingClaimsTabLabel(tab.label, count) : undefined}>
            {tab.label}
            {count > 0 && <CountBadge>{figureWords(count)}</CountBadge>}
          </Tab>
        );
      })}
    </nav>
  );
}
