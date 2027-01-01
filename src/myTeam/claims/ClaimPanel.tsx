import { useId } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { playerCardPath } from "../../playerCard/paths";
import { menuGlyph } from "../../shared/controls/words";
import { MoreLink } from "../../ui/MoreLink";
import { MOVE_ACTION, Panel, PANEL_BODY } from "../../ui/Panel";
import { Chip, FailsChips, PlayerName } from "./ClaimCells";
import type { PendingClaim } from "./seam";
import type { TeamSquad } from "../seam";
import { chooseDropWords, claimInLabel, claimPanelTitle, dropLabel, dropNobodyWords, dropOptionWords, moveDownWords, moveUpWords, playerCardWords, runGroupWords, withdrawWords } from "./words";

// The selected claim's panel (#1200; the team-transactions picture, #1031: "Claim 2", its run on
// the plate), at the top of the Transactions tab's right-hand column: In, the claimed player, with
// his player card; Out, the drop picker, a change keeping the claim's rank (Craig, 6 Nov 2026); the
// "Fails if bid 1 goes through" chip, where an earlier claim in the run drops the same player, and
// "Fails unless his trade is stopped", where he is in a trade under review (`S08.57`); Move up,
// Move down and Withdraw. While claims are closed the Out picker is shut; Move and Withdraw stay in
// the lock, going only before the draft is over (Craig, 11 Nov 2026, on #1590).

/** A player the Drop picker offers: one of the manager's squad. */
type SquadPlayer = Pick<TeamSquad["players"][number], "code" | "name" | "positions" | "club">;
/** Under the In and Out words' column. */
const UNDER_PLAYERS = "pl-15";
const ACTION = `${MOVE_ACTION} px-3`;

export function ClaimPanel({
  leagueId,
  claim,
  rank,
  fails,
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
  /** What would stop it going through (claimGroups.ts's `failsOf`). */
  fails: readonly string[];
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
  const { drop } = claim;
  const offered = drop === null || squad.some(({ code }) => code === drop.playerCode) ? squad : [...squad, { ...drop, code: drop.playerCode, name: drop.playerName }];
  const nobodyWords = full ? chooseDropWords : dropNobodyWords;
  return (
    <Panel title={claimPanelTitle(rank)} aside={<span className="text-soft">{runGroupWords(claim.run)}</span>}>
      <div className={PANEL_BODY}>
        <p className="flex items-center gap-3">
          <span className="w-12 text-soft">{claimInLabel}</span>
          <span className="flex grow items-center gap-2">
            <Chip player={claim.claim} />
            <PlayerName player={claim.claim} />
          </span>
          <MoreLink to={playerCardPath(leagueId, claim.claim.playerCode)} className="lg:min-h-0">{playerCardWords}</MoreLink>
        </p>
        <p className="flex items-center gap-3">
          <label htmlFor={dropId} className="w-12 text-soft">
            {dropLabel}
          </label>
          {/* The browser's own list, laid clear over the player as the rows draw him. */}
          <span className="relative flex w-2/3 items-center gap-2 text-box has-focus-visible:[outline:var(--focus-ring)] has-focus-visible:outline-offset-(--focus-ring-offset) has-disabled:opacity-50 lg:min-h-row">
            <span aria-hidden="true" className="flex min-w-0 grow items-center gap-2 overflow-hidden">
              {drop === null ? (
                nobodyWords
              ) : (
                <>
                  <Chip player={drop} />
                  <PlayerName player={drop} />
                </>
              )}
            </span>
            <span aria-hidden="true">{menuGlyph}</span>
            <select
              id={dropId}
              className="absolute inset-x-0 -inset-y-px w-full cursor-pointer bg-panel-solid text-fact opacity-0"
              disabled={!open || busy}
              value={drop?.playerCode ?? ""}
              onChange={(event) => onChangeDrop(event.target.value === "" ? null : Number(event.target.value))}
            >
              <option value="" disabled={full}>
                {nobodyWords}
              </option>
              {offered.map((player) => (
                <option key={player.code} value={player.code}>
                  {dropOptionWords(player)}
                </option>
              ))}
            </select>
          </span>
        </p>
        {fails.length > 0 && (
          <p className={`flex flex-wrap gap-2 ${UNDER_PLAYERS}`}>
            <FailsChips fails={fails} />
          </p>
        )}
        {canRank && (
          <p className={`flex flex-wrap gap-2 ${UNDER_PLAYERS}`}>
            <button type="button" className={ACTION} disabled={busy || !canMove.up} onClick={() => onMove(-1)}>
              {moveUpWords}
            </button>
            <button type="button" className={ACTION} disabled={busy || !canMove.down} onClick={() => onMove(1)}>
              {moveDownWords}
            </button>
            <button type="button" className={ACTION} disabled={busy} onClick={onWithdraw}>
              {withdrawWords}
            </button>
          </p>
        )}
      </div>
    </Panel>
  );
}
