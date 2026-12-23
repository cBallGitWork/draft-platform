import { useState } from "react";
import { joinPath, noLinkWords } from "../../convex/joining/joiningShared";
import { useChange } from "../shared/useChange";
import { PANEL_BODY, Panel, Problem, Status } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import type { InvitesPageData, JoiningSeam } from "./seam";
import { inviteLinkWords } from "./words";

/** Puts `link` on the clipboard: null, or what to do instead when the browser won't. */
async function copy(link: string): Promise<string | null> {
  try {
    await navigator.clipboard.writeText(link);
    return null;
  } catch {
    return inviteLinkWords.copyFailed;
  }
}

/** spec/13, Joining: the league's one invite link, to copy and share; switching it off or replacing
 *  it stops the old one working. */
export function InviteLinkPanel({ page, joining }: { page: InvitesPageData; joining: JoiningSeam }) {
  const { busy, problem, run } = useChange();
  const [copied, setCopied] = useState<string | null>(null);
  const link = page.linkToken === null ? null : new URL(joinPath(page.linkToken), window.location.origin).href;
  const makeLink = () => void run(() => joining.makeLink(page.leagueId));

  return (
    <Panel title={inviteLinkWords.title}>
      <Problem problem={problem} />
      <div className={PANEL_BODY}>
        {link === null ? (
          <p className="text-soft">{noLinkWords}</p>
        ) : (
          <>
            <input aria-label={inviteLinkWords.label} readOnly value={link} onFocus={(event) => event.target.select()} className="text-box lg:min-h-8" />
            <span className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy} onClick={() => void run(() => copy(link), () => setCopied(link))} className="action lg:min-h-8">
                {inviteLinkWords.copy}
              </button>
              <button type="button" disabled={busy} onClick={makeLink} className="secondary-action lg:min-h-row lg:px-3">
                {inviteLinkWords.replace}
              </button>
              <Status words={copied === link ? inviteLinkWords.copied : null} className="text-soft" />
            </span>
          </>
        )}
      </div>
      <div className="border-t border-panel-rule px-3">
        <TickBox checked={link !== null} disabled={busy} onChange={(on) => (on ? makeLink() : void run(() => joining.switchOffLink(page.leagueId)))}>
          {inviteLinkWords.on}
        </TickBox>
      </div>
    </Panel>
  );
}
