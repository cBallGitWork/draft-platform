import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { squadIsFull } from "../../convex/leagues/leagueLimits";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { NoTeamYet } from "./NoTeamYet";
import { Loading, Problem } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { byRun, failsOf, movedBy } from "./claims/claimGroups";
import { ClaimPanel } from "./claims/ClaimPanel";
import { canRank, ClaimsPanel, closedWords } from "./claims/ClaimsPanel";
import { RunsPanel, WaiverOrderPanel } from "./claims/WaiverOrderPanel";
import { claimsLoadingWords, waiverOrderLoadingWords, type ClaimsView } from "./claims/words";
import { TeamPage } from "./header/TeamHeader";
import { HistoryPanel } from "./HistoryPanel";
import type { MyTeamSeam } from "./seam";
import { TRANSACTIONS_TITLE } from "./words";

/** My team's Transactions tab (spec/12, My team's tabs; #1200, the waivers picture; #1031, the
 *  team-transactions picture): the team's pending claims by run, its history, newest first; beside
 *  them the selected claim's panel, the waiver order and the runs; all of it under My team's header
 *  band (header/TeamHeader.tsx), as the other tabs are. */
export function TransactionsPage({ league, seam, claimsView }: { league: LeagueSummary; seam: MyTeamSeam; claimsView?: ClaimsView }) {
  if (league.teamName === null) return <NoTeamYet title={TRANSACTIONS_TITLE} league={league} seam={seam} />;
  return (
    <TeamPage league={league} teamName={league.teamName} seam={seam}>
      <TransactionsBody league={league} teamName={league.teamName} seam={seam} claimsView={claimsView} />
    </TeamPage>
  );
}

function TransactionsBody({ league, teamName, seam, claimsView }: { league: LeagueSummary; teamName: string; seam: MyTeamSeam; claimsView?: ClaimsView }) {
  const { leagueId } = league;
  const found = seam.useTeamTransactions(leagueId);
  const claims = seam.usePendingClaims(leagueId);
  const waivers = seam.useWaivers(leagueId);
  const squad = seam.useTeamSquad(leagueId);
  const changes = seam.useClaimChanges();
  const change = useChange();
  const [selectedId, setSelectedId] = useState<Id<"waiverClaims"> | null>(null);
  const mine = claims?.filter(({ yours }) => yours) ?? [];
  // A claim tried or withdrawn since it was selected takes its panel with it.
  const group = byRun(mine).find((each) => each.claims.some(({ claimId }) => claimId === selectedId));
  const index = group?.claims.findIndex(({ claimId }) => claimId === selectedId) ?? -1;
  const selected = group === undefined ? null : group.claims[index];
  const open = closedWords(waivers) === null;
  // On a phone the bid's panel tops the column under every bid and the history, so it is scrolled to.
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>();

  function select(claimId: Id<"waiverClaims">) {
    change.clear();
    setSelectedId(claimId);
    reveal();
  }

  return (
    <div className="mt-2 flex flex-wrap items-start gap-2">
      <div className="flex min-w-0 grow-3 basis-squad-table flex-col gap-2">
        {/* Here, not in the claim's panel: a drag needs no claim selected, and a claim settled closes its panel. */}
        <Problem problem={change.problem} />
        {claims === undefined ? (
          <Loading className="bg-panel px-3 py-2">{claimsLoadingWords}</Loading>
        ) : (
          <ClaimsPanel
            claims={claims}
            waivers={waivers}
            runsLeague={league.powers.runs}
            view={claimsView}
            selected={selected?.claimId ?? null}
            onSelect={select}
            onReorder={(ids) => void change.run(() => changes.rank(leagueId, ids))}
            busy={change.busy}
          />
        )}
        <HistoryPanel leagueId={leagueId} teamName={teamName} found={found} />
      </div>
      <div ref={column} className="flex min-w-0 grow basis-signing-widgets flex-col gap-2 lg:grow-0">
        {selected !== null && group !== undefined && (
          <ClaimPanel
            key={selected.claimId}
            leagueId={leagueId}
            claim={selected}
            rank={index + 1}
            fails={failsOf(group, index)}
            squad={squad?.players ?? []}
            full={squad !== undefined && squad !== null && squadIsFull(squad.players.length, squad.squadMaximum)}
            open={open}
            canRank={canRank(waivers)}
            busy={change.busy}
            canMove={{ up: movedBy(mine, selected.claimId, -1) !== null, down: movedBy(mine, selected.claimId, 1) !== null }}
            onMove={(step) => {
              const ids = movedBy(mine, selected.claimId, step);
              if (ids !== null) void change.run(() => changes.rank(leagueId, ids));
            }}
            onWithdraw={() => void change.run(() => changes.withdraw(leagueId, selected.claimId))}
            onChangeDrop={(dropPlayerId) => void change.run(() => changes.changeDrop(leagueId, selected.claimId, dropPlayerId))}
          />
        )}
        {waivers === undefined ? (
          <Loading className="bg-panel px-3 py-2">{waiverOrderLoadingWords}</Loading>
        ) : (
          waivers !== null && (
            <>
              <WaiverOrderPanel waivers={waivers} />
              <RunsPanel waivers={waivers} claims={mine} />
            </>
          )
        )}
      </div>
    </div>
  );
}
