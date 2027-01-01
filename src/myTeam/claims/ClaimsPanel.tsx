import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { SCOUTING_PATH } from "../../frame/menu";
import { Choice } from "../../ui/Choice";
import { TAKES_THE_TAP } from "../../ui/ShortFor";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { TERM_ENTRIES } from "../../guide/paths";
import { GuideTerm } from "../../ui/GuideTerm";
import { Panel, PanelNote } from "../../ui/Panel";
import { figureOrNone } from "../words";
import { byRun, failsOf, groupOf, movedOnto } from "./claimGroups";
import { Chip, CLAIM_ROW, claimCellClass, DropCell, GROUP_ROW, PlayerName } from "./ClaimCells";
import { EveryTeamTable } from "./EveryTeamTable";
import type { PendingClaim, WaiversView } from "./seam";
import {
  bidsGroupWords,
  claimColumns,
  CLAIMS_TITLE,
  claimsClosedWords,
  claimsInWords,
  claimsNotOpenWords,
  claimsTableLabel,
  claimsViewLabel,
  claimsViews,
  claimsViewWords,
  dragGlyph,
  dragHandleLabel,
  noClaimsWords,
  PENDING_CLAIMS_TITLE,
  playersOnWaiversWords,
  selectClaimLabel,
  teamsWithoutClaimsWords,
  type ClaimsView,
} from "./words";

// The Transactions tab's pending claims (#1200; the waivers picture, 1440.png): the manager's own,
// grouped by run and ranked within each, a row's handle dragging it within its run; a click on a
// row selects it, its panel opening on the right (ClaimPanel.tsx). The tab over it counts them, so
// it has no plate of its own, each group saying what it is (Craig, 1 Jan 2027). The commissioner switches to
// every team's (EveryTeamTable.tsx). While claims are closed, the panel says so in a word; in the
// lock the handles stay, since a claim in can still be ranked or withdrawn, only new ones shut
// (Craig, 11 Nov 2026, on #1590), and before the draft is over they go (the README's Not drawn).

const MINE_COLUMNS = ["handle", "rank", "positions", "in", "points", "out"] as const;

/** The word why claims can't be changed now, or null while they can. */
export function closedWords(waivers: WaiversView | undefined): string | null {
  if (!waivers) return null;
  if (!waivers.drafted) return claimsNotOpenWords;
  return waivers.locked ? claimsClosedWords : null;
}

/** Whether a claim in can be ranked again or withdrawn: in the lock too, only new claims and a
 *  change of drop being shut (Craig, 11 Nov 2026, on #1590). */
export function canRank(waivers: WaiversView | undefined): boolean {
  return waivers?.drafted !== false;
}

export function ClaimsPanel({
  claims,
  waivers,
  runsLeague,
  view: opensOn = "mine",
  selected,
  onSelect,
  onReorder,
  busy,
}: {
  /** The claims the caller sees: his own, or every team's for whoever runs the league. */
  claims: readonly PendingClaim[];
  waivers: WaiversView | undefined;
  runsLeague: boolean;
  /** The view it opens on: the address's, so the Waivers panel's See them › lands on every team's (S08.31). */
  view?: ClaimsView;
  selected: Id<"waiverClaims"> | null;
  onSelect(claimId: Id<"waiverClaims">): void;
  onReorder(claimIds: Id<"waiverClaims">[]): void;
  /** A change is saving: a drag waits for it, as the Move buttons do, since an order built from
   *  the claims drawn before the first save landed would undo it (#1490). */
  busy: boolean;
}) {
  const [view, setView] = useState<ClaimsView>(opensOn);
  const mine = claims.filter(({ yours }) => yours);
  const closed = closedWords(waivers);
  const everyTeam = runsLeague && view === "everyTeam";
  const withoutClaims = (waivers?.teams.length ?? 0) - new Set(claims.map(({ teamId }) => teamId)).size;
  return (
    <Panel title={runsLeague ? CLAIMS_TITLE : PENDING_CLAIMS_TITLE} titleShown={false}>
      {runsLeague && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 bg-plate px-3 shadow-bevel-plate lg:min-h-subtab">
          <Choice label={claimsViewLabel} labelShown={false} name="claims-view" options={claimsViews} words={claimsViewWords} chosen={view} onChoose={setView} onPlate />
          {everyTeam && waivers && (
            <GuideTerm entry={TERM_ENTRIES.bids} className="text-soft">
              {teamsWithoutClaimsWords(withoutClaims)}
            </GuideTerm>
          )}
        </div>
      )}
      {closed !== null && <PanelNote>{closed}</PanelNote>}
      {everyTeam ? (
        <EveryTeamTable claims={claims} waivers={waivers} />
      ) : mine.length === 0 ? (
        <PanelNote>
          <GuideTerm entry={TERM_ENTRIES.bids}>{noClaimsWords}</GuideTerm>
        </PanelNote>
      ) : (
        <MineTable claims={mine} rankable={canRank(waivers)} busy={busy} selected={selected} onSelect={onSelect} onReorder={onReorder} />
      )}
      <p className="border-t border-panel-rule px-3 py-2">
        <Link to={SCOUTING_PATH} className="inline-flex min-h-tap items-center lg:min-h-0">
          {playersOnWaiversWords}
        </Link>
      </p>
    </Panel>
  );
}

function MineTable({
  claims,
  rankable,
  busy,
  selected,
  onSelect,
  onReorder,
}: {
  claims: readonly PendingClaim[];
  rankable: boolean;
  busy: boolean;
  selected: Id<"waiverClaims"> | null;
  onSelect(claimId: Id<"waiverClaims">): void;
  onReorder(claimIds: Id<"waiverClaims">[]): void;
}) {
  const [dragging, setDragging] = useState<Id<"waiverClaims"> | null>(null);
  const shown = rankable ? MINE_COLUMNS : MINE_COLUMNS.filter((column) => column !== "handle");
  function dropOnto(targetId: Id<"waiverClaims">) {
    const ids = dragging === null || busy ? null : movedOnto(claims, dragging, targetId);
    setDragging(null);
    if (ids !== null) onReorder(ids);
  }
  return (
    <table aria-label={claimsTableLabel} className="w-full border-collapse">
      <ColumnHeads columns={claimColumns} shown={shown} classOf={claimCellClass} />
      {byRun(claims).map((group) => (
        <tbody key={groupOf(group)}>
          <tr className={GROUP_ROW}>
            <th scope="rowgroup" colSpan={shown.length} className="px-3 text-left">
              <span className="font-semibold text-lead">
                <GuideTerm entry={TERM_ENTRIES.bids} className="text-inherit">
                  {bidsGroupWords(group.run)}
                </GuideTerm>
              </span> <span className="ml-1 font-normal text-soft">{claimsInWords(group.claims.length)}</span>
            </th>
          </tr>
          {group.claims.map((claim, index) => (
            <tr
              key={claim.claimId}
              aria-current={selected === claim.claimId || undefined}
              {...TAKES_THE_TAP}
              onClick={() => onSelect(claim.claimId)}
              onDragOver={rankable ? (event) => event.preventDefault() : undefined}
              onDrop={rankable ? () => dropOnto(claim.claimId) : undefined}
              className={`${CLAIM_ROW} cursor-pointer aria-current:bg-row-picked aria-current:shadow-current-edge`}
            >
              {rankable && (
                <td className={claimCellClass("handle")}>
                  <span
                    draggable={!busy}
                    role="img"
                    aria-label={dragHandleLabel(claim.claim.playerName)}
                    onDragStart={() => setDragging(busy ? null : claim.claimId)}
                    onDragEnd={() => setDragging(null)}
                    className={busy ? "text-muted" : "cursor-grab text-muted"}
                  >
                    {dragGlyph}
                  </span>
                </td>
              )}
              <td className={claimCellClass("rank")}>{index + 1}</td>
              <td className={claimCellClass("positions")}>
                <Chip player={claim.claim} />
              </td>
              <th scope="row" className={claimCellClass("in")}>
                <button
                  type="button"
                  aria-expanded={selected === claim.claimId}
                  aria-label={selectClaimLabel(claim.claim.playerName, claim.claim.club)}
                  className="flex min-h-tap items-center lg:min-h-0"
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect(claim.claimId);
                  }}
                >
                  <PlayerName player={claim.claim} />
                </button>
              </th>
              <td className={`${claimCellClass("points")} text-figure`}>{figureOrNone(claim.claim.recentPoints)}</td>
              <td className={claimCellClass("out")}>
                <DropCell drop={claim.drop} fails={failsOf(group, index)} />
              </td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
