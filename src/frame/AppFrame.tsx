import { Outlet, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { AuthActions } from "../signIn/seam";
import { AccountLink } from "../account/AccountLink";
import { FeedbackLink } from "../feedback/FeedbackPage";
import { GuideLink } from "../guide/GuideLink";
import { Continue } from "./topBar/Continue";
import { MAIL_PATH, menuPathBesides, MY_TEAM_TRANSACTIONS_PATH, sectionAt, sectionsWith } from "./menu";
import { figureWords } from "../shared/words";
import { MainMenu, MenuTab } from "./topBar/MenuTab";
import { TOP_BAR, TOP_BAR_ROW } from "../ui/Panel";
import { ProductName } from "./topBar/ProductName";
import { SignOut } from "./topBar/SignOut";
import type { TopBarState } from "./topBar/topBarState";
import { CountBadge, SectionTab } from "../ui/SectionTabs";
import { pendingClaimsTabLabel, sectionTabsLabel } from "./words";

/** The signed-in frame: the top menu with the league it is in, Guide, Feedback, Continue, Account and Sign out, the
 *  active section's tabs under it, and the page, under the banner, if one shows. The menu holds the
 *  draft room while `draftInMenu`, the Commissioner section while `runsLeague`, and, last, the league's `rules`
 *  while the app is in one (S03.12). */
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
  const tabs = sectionAt(pathname)?.tabs ?? [];

  return (
    <>
      <header className={TOP_BAR}>
        <div className={TOP_BAR_ROW}>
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
          <GuideLink />
          <FeedbackLink />
          <Continue next={topBar.next} />
          <AccountLink />
          <SignOut onSignOut={onSignOut} />
        </div>
        {tabs.length > 0 && (
          <nav aria-label={sectionTabsLabel} className="flex flex-wrap bg-panel shadow-panel-top">
            {tabs.map((tab) => {
              // My team's Transactions tab counts the manager's pending claims (#1200).
              const count = tab.path === MY_TEAM_TRANSACTIONS_PATH ? (topBar.pendingClaims ?? 0) : 0;
              return (
                <SectionTab key={tab.path} path={tab.path} label={count > 0 ? pendingClaimsTabLabel(tab.label, count) : undefined}>
                  {tab.label}
                  {count > 0 && <CountBadge>{figureWords(count)}</CountBadge>}
                </SectionTab>
              );
            })}
          </nav>
        )}
      </header>
      <main className="p-2">
        {banner}
        <Outlet />
      </main>
    </>
  );
}
