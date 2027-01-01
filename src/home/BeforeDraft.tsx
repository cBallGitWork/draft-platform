import { Link } from "@tanstack/react-router";
import { DRAFT_PATH, MY_TEAM_SETTINGS_PATH } from "../frame/menu";
import { GUIDE_PATH, LINK_ENTRIES } from "../guide/paths";
import { Panel } from "../ui/Panel";
import { useEntrySearch } from "../ui/useEntrySearch";
import { LINE } from "./RunLeague";
import type { LeagueHome } from "./seam";
import { BEFORE_DRAFT_TITLE, beforeDraftLabel, howDraftWorksWords, nameTeamWords, queuePlayersWords } from "./words";

/** Before the draft (S12.80), in Run the league's panel and lines: what the reader's team still has
 *  to do first, each line opening where it is done. Naming the team goes once it has a name of its
 *  own, queueing once his queue holds anyone; how the draft works stays. Only for someone running a
 *  team, until the draft is over. */
export function BeforeDraft({ beforeDraft }: { beforeDraft: LeagueHome["beforeDraft"] }) {
  const draftEntry = useEntrySearch(LINK_ENTRIES.draft);
  if (beforeDraft === null) return null;
  const lines = [
    ...(beforeDraft.nameToSet ? [{ label: nameTeamWords, to: MY_TEAM_SETTINGS_PATH }] : []),
    ...(beforeDraft.queueEmpty ? [{ label: queuePlayersWords, to: DRAFT_PATH }] : []),
    { label: howDraftWorksWords, to: GUIDE_PATH, search: draftEntry },
  ];
  return (
    <Panel title={BEFORE_DRAFT_TITLE}>
      <ul aria-label={beforeDraftLabel}>
        {lines.map(({ label, to, search }) => (
          <li key={label} className="border-b border-panel-rule">
            <Link to={to} search={search} className={`${LINE} hover:bg-stepper`}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
