import { useRef, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { COMMISSIONER_INVITES_PATH } from "../frame/menu";
import { inviteToTeam, invitesPath } from "../joining/paths";
import { LeagueHeading } from "../leagues/LeagueLinks";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { unheldNoticeWords } from "../shared/words";
import { Loading, Notice, PAGE_STACK, PageSection, Panel, Status } from "../ui/Panel";
import { AddPlayer } from "./AddPlayer";
import { ManagerPanel } from "./ManagerPanel";
import { PlayerPanel } from "./PlayerPanel";
import type { SquadsSeam, SquadWithWarnings } from "./seam";
import { TeamsPanel } from "./TeamsPanel";
import { TeamSquad } from "./TeamSquad";
import { loadingTeamWords, loadingWords, SQUADS_TITLE } from "./words";

/** A league's squads (spec/15, Assigning players), for its commissioners and the admin, laid out as
 *  docs/design/approved/commissioner-squads: the teams, the picked one's squad, and the picked
 *  player's and the manager's panels. `inSection` under the Commissioner section's title plate,
 *  which names the page and its league, so its own is left off. */
export function SquadsPage({ league, seam, inSection = false }: { league: LeagueSummary; seam: SquadsSeam; inSection?: boolean }) {
  const squads = seam.useSquads(league.leagueId);
  const notice = squads?.some((squad) => squad.unheld.length > 0) && <Notice>{unheldNoticeWords}</Notice>;
  return (
    <div className={PAGE_STACK}>
      {inSection ? (
        notice
      ) : (
        <PageSection title={SQUADS_TITLE} className="bg-panel">
          <LeagueHeading name={league.name} />
          {notice}
        </PageSection>
      )}
      {squads === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <Squads leagueId={league.leagueId} seam={seam} squads={squads} invitesAt={inSection ? COMMISSIONER_INVITES_PATH : invitesPath(league.leagueId)} />
      )}
    </div>
  );
}

function Squads({ leagueId, seam, squads, invitesAt }: { leagueId: Id<"leagues">; seam: SquadsSeam; squads: readonly SquadWithWarnings[]; invitesAt: string }) {
  const [teamId, pickTeam] = useChoiceAmong(squads.map((squad) => squad.teamId));
  const [playerCode, setPlayer] = useState<number | null>(null);
  /** What the commissioner just did, until he picks a team or player or makes another change. */
  const [done, say] = useState<string | null>(null);
  const squad = squads.find((each) => each.teamId === teamId);
  function pickPlayer(code: number | null) {
    say(null);
    setPlayer(code);
  }
  function open(team: Id<"teams">, code: number | null) {
    pickTeam(team);
    pickPlayer(code);
  }
  return (
    <div className="grid items-start gap-2 lg:grid-cols-commissioner-squads">
      <TeamsPanel squads={squads} picked={teamId} onPick={(team) => open(team, null)} />
      {squad !== undefined && (
        <PickedTeam
          leagueId={leagueId}
          seam={seam}
          squads={squads}
          squad={squad}
          playerCode={playerCode}
          pickPlayer={pickPlayer}
          open={open}
          invitesAt={invitesAt}
          done={done}
          say={say}
        />
      )}
    </div>
  );
}

/** The picked team: its squad over adding a player to it, and beside them the picked player and its
 *  manager. */
function PickedTeam({
  leagueId,
  seam,
  squads,
  squad,
  playerCode,
  pickPlayer,
  open,
  invitesAt,
  done,
  say,
}: {
  leagueId: Id<"leagues">;
  seam: SquadsSeam;
  squads: readonly SquadWithWarnings[];
  squad: SquadWithWarnings;
  playerCode: number | null;
  pickPlayer: (code: number | null) => void;
  /** Opens a player on another team. */
  open: (team: Id<"teams">, code: number) => void;
  invitesAt: string;
  /** What was just done, said over the squad, or null. */
  done: string | null;
  say: (words: string | null) => void;
}) {
  const players = seam.useTeamPlayers(leagueId, squad.teamId);
  const player = players?.find(({ code }) => code === playerCode);
  const table = useRef<HTMLDivElement>(null);
  /** A player moved or released takes his panel with him, so the focus goes back to the squad, over
   *  which what was done is said. */
  function gone(words: string) {
    pickPlayer(null);
    say(words);
    table.current?.focus();
  }
  /** Opening a found player on his own team takes the pressed row with it, so the focus goes to that squad. */
  function openFound(team: Id<"teams">, code: number) {
    open(team, code);
    table.current?.focus();
  }
  return (
    <>
      <div className="flex min-w-0 flex-col gap-2">
        <div ref={table} tabIndex={-1}>
          {/* In the squad's block, never the column's gap, so with nothing done it takes no room. */}
          <Status words={done} className="mb-2 text-derived" />
          {players === undefined ? (
            <Panel title={squad.teamName}>
              <Loading className="px-3 py-2">{loadingTeamWords}</Loading>
            </Panel>
          ) : (
            <TeamSquad squad={squad} players={players} picked={playerCode} onPick={pickPlayer} />
          )}
        </div>
        {/* Keyed on the team, so a refusal or a player picked for one is never read as another's. */}
        <AddPlayer key={squad.teamId} leagueId={leagueId} seam={seam} squad={squad} squads={squads} open={openFound} say={say} />
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {player !== undefined && <PlayerPanel key={player.code} leagueId={leagueId} seam={seam} player={player} squad={squad} squads={squads} onGone={gone} />}
        {/* Keyed on its manager too, so a question asked about one closes once the team has another. */}
        <ManagerPanel key={`${squad.teamId} ${squad.managerEmail}`} leagueId={leagueId} seam={seam} squad={squad} invite={inviteToTeam(invitesAt, squad.teamId)} onChanging={() => say(null)} />
      </div>
    </>
  );
}
