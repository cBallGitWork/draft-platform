import type { ReactNode } from "react";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import { NoTeamYet } from "../NoTeamYet";
import { DRAFT_PATH } from "../../frame/menu";
import { MoreLink } from "../../ui/MoreLink";
import { Loading, PanelNote } from "../../ui/Panel";
import { useMinute } from "../../shared/useMinute";
import { TeamPage } from "../header/TeamHeader";
import { ClassicEditor } from "./classic/ClassicEditor";
import { LineupEditor } from "./LineupEditor";
import type { MyTeamSeam } from "../seam";
import { draftRoomLink, seasonOverWords, stillToDraftWords, TACTICS_TITLE, tacticsLoadingWords } from "./words";

/** My team's Tactics tab (#14; spec/12, My team; spec/05; the approved Tactics picture): under My
 *  team's header band, the lineup to set (LineupEditor.tsx, or a classic league's, classic/ClassicEditor.tsx). Each move saves itself, and Undo walks
 *  back through every move since the tab was opened (spec/05, Moving players; #851). A player
 *  dropped into a slot starts on his best-star role (#11). `selected`, from the address, opens that
 *  player's panel (#1008). Until the league's draft is done it says so, with the way to the draft
 *  room, and nothing to set (`S05.106`). */
export function TacticsPage({ league, seam, selected }: { league: LeagueSummary; seam: MyTeamSeam; selected?: number }) {
  if (league.teamName === null) return <NoTeamYet title={TACTICS_TITLE} league={league} seam={seam} />;
  return <TacticsBody league={league} teamName={league.teamName} seam={seam} selected={selected} />;
}

function TacticsBody({ league, teamName, seam, selected }: { league: LeagueSummary; teamName: string; seam: MyTeamSeam; selected: number | undefined }) {
  const now = useMinute();
  const tactics = seam.useTactics(league.leagueId, now);
  seam.useTacticsOpened(league.leagueId, tactics?.kind === "open" ? tactics.gameweek : null);
  const note = (words: string, wayOn?: ReactNode) => (
    <TeamPage league={league} teamName={teamName} seam={seam}>
      <div className="bg-panel">{tactics === undefined ? <Loading className="px-3 py-2">{words}</Loading> : <PanelNote>{words}</PanelNote>}{wayOn}</div>
    </TeamPage>
  );
  if (tactics === undefined) return note(tacticsLoadingWords);
  if (tactics.kind === "seasonOver") return note(seasonOverWords);
  if (tactics.kind === "stillToDraft") return note(stillToDraftWords, <MoreLink to={DRAFT_PATH} className="px-3 pb-2">{draftRoomLink}</MoreLink>);
  return (
    <TeamPage league={league} teamName={teamName} seam={seam}>
      {/* Keyed by the gameweek, so a deadline passing mid-edit starts the next one afresh. */}
      {tactics.lineLimits === undefined ? (
        <LineupEditor key={tactics.gameweek} league={league} tactics={tactics} seam={seam} opened={selected} now={now} />
      ) : (
        <ClassicEditor key={tactics.gameweek} league={league} tactics={tactics} lineLimits={tactics.lineLimits} seam={seam} opened={selected} />
      )}
    </TeamPage>
  );
}
