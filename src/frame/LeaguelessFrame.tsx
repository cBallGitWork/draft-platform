import { Outlet } from "@tanstack/react-router";
import type { AuthActions } from "../signIn/seam";
import { AccountLink } from "../account/AccountLink";
import { FeedbackLink } from "../feedback/FeedbackPage";
import { GuideLink } from "../guide/GuideLink";
import { MAIL_PATH } from "./menu";
import { MainMenu, MenuTab } from "./topBar/MenuTab";
import { PAGE_MAIN, TOP_BAR, TOP_BAR_LINK, TOP_BAR_ROW } from "../ui/Panel";
import { PageNoticeProvider, type FrameNotice } from "../ui/pageNotice";
import { ProductName } from "./topBar/ProductName";
import { SignOut } from "./topBar/SignOut";
import { MAIL_TITLE } from "../shared/words";
import { LEAGUES_PATH } from "../leagues/paths";
import { LEAGUES_TITLE } from "../leagues/words";

/** The frame for someone signed in but in no league: the name, their leagues, Mail with its count,
 *  Guide, Feedback, Account and Sign out, and the scoring notice, if one shows, in the page's title bar. No league's sections. */
export function LeaguelessFrame({ unreadMail, onSignOut, notice }: { unreadMail: number; onSignOut: AuthActions["signOut"]; notice: FrameNotice }) {
  return (
    <>
      <header className={`${TOP_BAR_ROW} ${TOP_BAR}`}>
        <ProductName />
        <MainMenu>
          <MenuTab path={LEAGUES_PATH} label={LEAGUES_TITLE} />
          <MenuTab path={MAIL_PATH} label={MAIL_TITLE} unreadMail={unreadMail} />
        </MainMenu>
        <span className="grow" />
        <GuideLink />
        <FeedbackLink />
        <AccountLink />
        <SignOut onSignOut={onSignOut} className={TOP_BAR_LINK} />
      </header>
      <main className={PAGE_MAIN}>
        <PageNoticeProvider draw={notice.tag}>
          <Outlet />
        </PageNoticeProvider>
      </main>
    </>
  );
}
