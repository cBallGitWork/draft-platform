import { Link } from "@tanstack/react-router";
import { useId } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { playerCardPath } from "../../playerCard/paths";
import { Panel, PANEL_BODY } from "../../ui/Panel";
import { Chip, FailsChip, PlayerName } from "./ClaimCells";
import type { PendingClaim } from "./seam";
import { chooseDropWords, claimInLabel, claimPanelTitle, dropLabel, dropNobodyWords, moveDownWords, moveUpWords, playerCardWords, runGroupWords, withdrawWords } from "./words";

// The selected claim's panel (#1200; the team-transactions picture, #1031: "Claim 2", its run on
// the plate), at the top of the Transactions tab's right-hand column: In, the claimed player, with
// his player card; Out, the drop picker, a change keeping the claim's rank (Craig, 6 Nov 2026); the
// "Fails if claim 1 wins" chip, where an earlier claim in the run drops the same player; Move up,
// Move down and Withdraw. While claims are closed the Out picker is shut; Move and Withdraw stay in
// the lock, going only before the draft is over (Craig, 11 Nov 2026, on #1590).

/** A player the Drop picker offers: one of the manager's squad. */
type SquadPlayer = { code: number; name: string };

export function ClaimPanel({
  leagueId,
  claim,
  rank,
  clash,
  squad,
  full,
  open,
  canRank,
  busy,
  canMove,
  onMove,
  onWithdraw,
  onChangeDrop,
}: {
  leagueId: Id<"leagues">;
  claim: PendingClaim;
  /** Its rank in its run. */
  rank: number;
  /** The earlier claim in its run dropping the same player: its rank. */
  clash: number | null;
  squad: readonly SquadPlayer[];
  /** The squad is full, so he can't change the drop to nobody (S08.19). */
  full: boolean;
  /** A change of drop can be made: not while claims are closed. */
  open: boolean;
  /** Move and Withdraw can be used: in the lock too, never before the draft is over. */
  canRank: boolean;
  /** A change to the claims is being saved. */
  busy: boolean;
  canMove: { up: boolean; down: boolean };
  onMove(step: -1 | 1): void;
  onWithdraw(): void;
  onChangeDrop(dropCode: number | null): void;
}) {
  const dropId = useId();
  // The drop he names is offered even if he has left the squad since, so the picker shows it.
  const offered = claim.drop === null || squad.some(({ code }) => code === claim.drop?.playerCode) ? squad : [...squad, { code: claim.drop.playerCode, name: claim.drop.playerName }];
  return (
    <Panel title={claimPanelTitle(rank)} aside={<span className="text-soft">{runGroupWords(claim.run)}</span>}>
      <div className={PANEL_BODY}>
        <p className="flex items-center gap-3">
          <span className="w-12 text-soft">{claimInLabel}</span>
          <span className="flex grow items-center gap-2">
            <Chip player={claim.claim} />
            <PlayerName player={claim.claim} />
          </span>
          <Link to={playerCardPath(leagueId, claim.claim.playerCode)}>{playerCardWords}</Link>
        </p>
        <p className="flex items-center gap-3">
          <label htmlFor={dropId} className="w-12 text-soft">
            {dropLabel}
          </label>
          <select
            id={dropId}
            className="text-box"
            disabled={!open || busy}
            value={claim.drop?.playerCode ?? ""}
            onChange={(event) => onChangeDrop(event.target.value === "" ? null : Number(event.target.value))}
          >
            <option value="" disabled={full}>
              {full ? chooseDropWords : dropNobodyWords}
            </option>
            {offered.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </p>
        {clash !== null && claim.drop !== null && (
          <p className="pl-15">
            <FailsChip clash={clash} />
          </p>
        )}
        {canRank && (
          <p className="flex flex-wrap gap-2 pl-15">
            <button type="button" className="secondary-action" disabled={busy || !canMove.up} onClick={() => onMove(-1)}>
              {moveUpWords}
            </button>
            <button type="button" className="secondary-action" disabled={busy || !canMove.down} onClick={() => onMove(1)}>
              {moveDownWords}
            </button>
            <button type="button" className="secondary-action" disabled={busy} onClick={onWithdraw}>
              {withdrawWords}
            </button>
          </p>
        )}
      </div>
    </Panel>
  );
}
