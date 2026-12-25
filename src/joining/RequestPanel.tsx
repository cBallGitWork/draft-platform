import { useChange } from "../shared/useChange";
import { whenWords } from "../shared/when/words";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import type { InvitesPageData, JoiningSeam } from "./seam";
import { TeamSelect, useTeamChoice } from "./TeamChoice";
import { emailWord, requestColumns, requestsWords } from "./words";

/** The picked join request: approved to a new team or one with no manager, or refused (spec/13
 *  S13.11). `onGone` once it is answered. */
export function RequestPanel({
  request,
  page,
  joining,
  onGone,
}: {
  request: InvitesPageData["requests"][number];
  page: InvitesPageData;
  joining: JoiningSeam;
  onGone: () => void;
}) {
  const choice = useTeamChoice(page);
  const { busy, problem, run } = useChange();
  const { teamId } = choice;
  async function answer(change: () => ReturnType<JoiningSeam["refuse"]>) {
    if (await run(change)) onGone();
  }
  return (
    <Panel title={request.name}>
      <PanelFacts
        facts={[
          [emailWord, request.email],
          [requestColumns.asked.short, whenWords(request.askedAt)],
        ]}
      />
      <Problem problem={problem} />
      <div className={`${PANEL_BODY} lg:flex-row lg:flex-wrap lg:items-end`}>
        <TeamSelect label={requestsWords.team} choice={choice} className="lg:w-50" />
        <span className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || teamId === undefined}
            onClick={() => teamId !== undefined && void answer(() => joining.approve(request.requestId, teamId))}
            className="action lg:min-h-8"
          >
            {requestsWords.approve}
          </button>
          <button type="button" disabled={busy} onClick={() => void answer(() => joining.refuse(request.requestId))} className="secondary-action lg:min-h-row lg:px-3">
            {requestsWords.refuse}
          </button>
        </span>
      </div>
    </Panel>
  );
}
