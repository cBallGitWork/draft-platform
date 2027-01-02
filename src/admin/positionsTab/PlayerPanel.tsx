import { useId, useState, type ReactNode } from "react";
import { AREAS, type Area } from "../../../convex/lineup/pitch";
import type { ChangeThresholds } from "../../../convex/positions/positionChanges";
import { POSITIONS, shownPosition, type Position } from "../../../convex/positions/positionTables";
import { seasonStartYear } from "../../../convex/shared/time";
import { useChange, type Changing } from "../../shared/useChange";
import { useChoiceAmong } from "../../shared/useChoiceAmong";
import { dayWords, gameweekShort } from "../../shared/when/words";
import { AREA_WORDS } from "../../shared/words";
import { cellClassOf, ColumnHeads } from "../../ui/ColumnHeads";
import { CloseButton, Loading, PANEL_BODY, Panel, Problem } from "../../ui/Panel";
import { PositionChip } from "../../ui/PositionChip";
import { FieldRow } from "../fields";
import type { AdminSeam, NameByHand, PlayerForAdmin } from "../seam";
import { loadingWords } from "../words";
import { HeldChips } from "./HeldChips";
import type { PlayerRow } from "./waitingRows";
import {
  approveStartsWords,
  areaLabel,
  asFeedWords,
  confirmLabelWords,
  flaggedChipWords,
  giveLabel,
  goesWords,
  keepWords,
  labelTitle,
  nameShownLabel,
  nameShownWords,
  noAreaWords,
  noPositionWords,
  playerAsideWords,
  positionsListLabel,
  proposedChipWords,
  readingLinks,
  removedChipWords,
  removeLabel,
  setAreaWords,
  setNameShownWords,
  setPositionLabel,
  setWords,
  sourceWords,
  startsColumns,
  startsTableLabel,
  staysWords,
  unconfirmedWords,
  wentWords,
} from "./words";

/** One player's panel (spec/06): his positions and where each came from, his starts, what waits on
 *  him, and setting or removing any position. */
export function PlayerPanel({ row, club, thresholds, seam }: { row: PlayerRow; club: string; thresholds: ChangeThresholds; seam: AdminSeam }) {
  const player = seam.usePlayer(row.playerId);
  const change = useChange();
  return (
    <Panel title={row.fullName} aside={<span className="text-soft">{playerAsideWords(club, row.kind)}</span>}>
      {player === undefined ? (
        <Loading className="p-3">{loadingWords}</Loading>
      ) : (
        <>
          {row.kind === "newSigning" && player.label !== null && (
            <p className={LINE}>
              <span className="font-semibold">{labelTitle}</span>
              <span className="text-soft">{player.label}</span>
            </p>
          )}
          <HeldPositions row={row} player={player} seam={seam} change={change} />
          {player.starts.length > 0 && <Starts name={row.name} starts={player.starts} />}
          <div className={PANEL_BODY}>
            <Waiting row={row} thresholds={thresholds} seam={seam} change={change} />
            {player.positions.length === 0 && <UnplacedArea playerId={row.playerId} held={player.unplacedArea} seam={seam} change={change} />}
            <GivePosition playerId={row.playerId} held={player.positions.map((each) => each.position)} seam={seam} change={change} />
            <NameShown code={row.playerId} wholeName={player.wholeName} seam={seam} change={change} />
            <Problem problem={change.problem} />
            <p className="text-soft">{staysWords}</p>
            <span className="flex flex-wrap gap-x-4">
              {readingLinks(row.fullName).map((link) => (
                <a key={link.label} href={link.href} target="_blank" rel="noreferrer" className="flex min-h-tap min-w-tap items-center lg:min-h-0">
                  {link.label}
                </a>
              ))}
            </span>
          </div>
        </>
      )}
    </Panel>
  );
}

/** One 28px line of the panel, ruled off from the next. */
const LINE = "flex min-h-row items-center justify-between gap-2 border-b border-panel-rule px-3";

type PlayerProps = { row: PlayerRow; player: PlayerForAdmin; seam: AdminSeam; change: Changing };

/** Each position he holds, to remove; those his starts would give him; and those a run elsewhere took. */
function HeldPositions({ row, player, seam, change }: PlayerProps) {
  const fromStarts = new Set(player.positions.filter((each) => each.source === "starts").map((each) => each.position));
  if (player.positions.length + player.proposals.length + player.removed.length === 0) {
    return (
      <p className={LINE}>
        <span className="flex items-center gap-3">
          <HeldChips positions={[]} />
          <span aria-hidden="true">{noPositionWords}</span>
        </span>
      </p>
    );
  }
  return (
    <ul aria-label={positionsListLabel(row.name)}>
      {player.positions.map((each) => (
        <PositionLine key={each.position} position={each.position} from={sourceWords(each.source, each.confirmed)}>
          {each.flaggedElsewhere !== null ? <EventChip>{flaggedChipWords(each.flaggedElsewhere)}</EventChip> : !each.confirmed && <EventChip>{unconfirmedWords}</EventChip>}
          <CloseButton
            label={removeLabel(each.position, row.name)}
            close={() => {
              if (!change.busy) void change.run(() => seam.removePosition(row.playerId, each.position));
            }}
            className="lg:min-h-0"
          />
        </PositionLine>
      ))}
      {player.proposals
        .filter((position) => !fromStarts.has(position))
        .map((position) => (
          <PositionLine key={`proposed ${position}`} position={position} from={sourceWords("starts", false)}>
            <EventChip>{proposedChipWords}</EventChip>
          </PositionLine>
        ))}
      {player.removed.map((position) => (
        <PositionLine key={`removed ${position}`} position={position} from={sourceWords("starts", false)}>
          <span className="text-muted">{removedChipWords}</span>
        </PositionLine>
      ))}
    </ul>
  );
}

function PositionLine({ position, from, children }: { position: Position; from: string; children: ReactNode }) {
  return (
    <li className={LINE}>
      <span className="flex items-center gap-3">
        <PositionChip label={position} />
        <span className="text-soft">{from}</span>
      </span>
      <span className="flex items-center gap-2">{children}</span>
    </li>
  );
}

/** A state that needs him, on a square solid chip (plate.md, Marks). */
function EventChip({ children }: { children: ReactNode }) {
  return <span className="bg-event px-1 font-bold text-ground">{children}</span>;
}

/** Where his newest starts put him, and when he last started there. */
function Starts({ name, starts }: { name: string; starts: PlayerForAdmin["starts"] }) {
  const classOf = (column: keyof typeof startsColumns) => `${cellClassOf(column !== "starts")} px-3`;
  return (
    <table aria-label={startsTableLabel(name)} className="w-full border-collapse">
      <ColumnHeads columns={startsColumns} classOf={classOf} />
      <tbody>
        {starts.map(({ position, starts: count, last }) => (
          <tr key={position} className="h-row border-b border-panel-rule">
            <th scope="row" className={classOf("position")}>
              <PositionChip label={position} />
            </th>
            <td className={`${classOf("starts")} font-bold text-figure`}>{count}</td>
            <td className={`${classOf("last")} text-soft`}>{lastWords(last)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** This season's gameweek, or the day of a match from last season or in no gameweek. */
function lastWords({ kickoff, gameweek }: PlayerForAdmin["starts"][number]["last"]): string {
  return gameweek !== null && seasonStartYear(kickoff) === seasonStartYear(Date.now()) ? gameweekShort(gameweek) : dayWords(kickoff);
}

/** What waits on him, and the one press that settles it. */
function Waiting({ row, thresholds, seam, change }: Omit<PlayerProps, "player"> & { thresholds: ChangeThresholds }) {
  const { kind, changing, playerId } = row;
  if (kind === "newSigning" || kind === "starts") {
    return (
      <button type="button" disabled={change.busy} onClick={() => void change.run(() => seam.approvePlayer(playerId))} className="action self-start">
        {kind === "starts" ? approveStartsWords(row.name) : confirmLabelWords}
      </button>
    );
  }
  if (changing === null) return null;
  return (
    <span className="flex items-center justify-between gap-3">
      <span className="text-soft">{(kind === "flagged" ? goesWords : wentWords)(changing, thresholds)}</span>
      <button type="button" disabled={change.busy} onClick={() => void change.run(() => seam.setPosition(playerId, changing))} className="action">
        {keepWords(changing)}
      </button>
    </span>
  );
}

/** The select's value for no area. */
const NO_AREA = "";

/** The area a player with no position counts towards for the squad minimums (`S06.1`); none, and he
 *  fills none. */
function UnplacedArea({ playerId, held, seam, change }: { playerId: number; held: Area | null; seam: AdminSeam; change: Changing }) {
  const [area, setArea] = useState<Area | null>(held);
  const id = useId();
  return (
    <FieldRow label={areaLabel} htmlFor={id}>
      <select id={id} value={area ?? NO_AREA} onChange={(event) => setArea(event.target.value === NO_AREA ? null : (event.target.value as Area))} className="text-box">
        <option value={NO_AREA}>{noAreaWords}</option>
        {AREAS.map((each) => (
          <option key={each} value={each}>
            {AREA_WORDS[each]}
          </option>
        ))}
      </select>
      <button type="button" aria-label={setAreaWords} disabled={change.busy || area === held} onClick={() => void change.run(() => seam.setUnplacedArea(playerId, area))} className="action">
        {setWords}
      </button>
    </FieldRow>
  );
}

/** The select's value for going by Sportmonks. */
const AS_FEED = "";

/** Whether his name shows whole or cut on the board and the pitch (`S04.64`): Sportmonks' say, or
 *  his by hand, which a load of the squads keeps. */
function NameShown({ code, wholeName, seam, change }: { code: number; wholeName: PlayerForAdmin["wholeName"]; seam: AdminSeam; change: Changing }) {
  const [byHand, setByHand] = useState<NameByHand | null>(wholeName.byHand);
  const id = useId();
  return (
    <FieldRow label={nameShownLabel} htmlFor={id}>
      <select id={id} value={byHand ?? AS_FEED} onChange={(event) => setByHand(event.target.value === AS_FEED ? null : (event.target.value as NameByHand))} className="text-box">
        <option value={AS_FEED}>{asFeedWords(wholeName.feed)}</option>
        {NAMES_BY_HAND.map((each) => (
          <option key={each} value={each}>
            {nameShownWords[each]}
          </option>
        ))}
      </select>
      <button type="button" aria-label={setNameShownWords} disabled={change.busy || byHand === wholeName.byHand} onClick={() => void change.run(() => seam.setNameByHand(code, byHand))} className="action">
        {setWords}
      </button>
    </FieldRow>
  );
}

const NAMES_BY_HAND: readonly NameByHand[] = ["whole", "cut"];

/** Any position he hasn't got, SS among them, which stays until the admin removes it. */
function GivePosition({ playerId, held, seam, change }: { playerId: number; held: readonly Position[]; seam: AdminSeam; change: Changing }) {
  const givable = POSITIONS.filter((position) => !held.includes(position));
  const [position, choose] = useChoiceAmong(givable);
  const id = useId();
  if (position === undefined) return null;
  return (
    <FieldRow label={giveLabel} htmlFor={id}>
      <select id={id} value={position} onChange={(event) => choose(event.target.value as Position)} className="text-box">
        {givable.map((each) => (
          <option key={each} value={each}>
            {shownPosition(each)}
          </option>
        ))}
      </select>
      <button type="button" aria-label={setPositionLabel} disabled={change.busy} onClick={() => void change.run(() => seam.setPosition(playerId, position))} className="secondary-action">
        {setWords}
      </button>
    </FieldRow>
  );
}
