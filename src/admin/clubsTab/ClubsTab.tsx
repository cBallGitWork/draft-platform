import { useState, type FormEvent } from "react";
import { isColour, SHIRT_PATTERNS, UNSET_COLOURS, type Pattern } from "../../../convex/football/clubs/clubColours";
import { ClubColoursProvider } from "../../ui/clubColours";
import { useChange } from "../../shared/useChange";
import { Choice } from "../../ui/Choice";
import { ColumnHeads, DESK_ONLY_CELL } from "../../ui/ColumnHeads";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, Problem } from "../../ui/Panel";
import { Shirt } from "../../ui/pitch/Shirt";
import { FieldRow, LIST_AND_PANEL } from "../fields";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { AdminSeam, ClubPoints, PositionsQueue } from "../seam";
import { LeaguePointsPanel, shownPoints } from "./LeaguePointsPanel";
import { loadingWords } from "../words";
import {
  clubColumns,
  clubsTitle,
  hexLabel,
  patternLabel,
  patternWords,
  pickClubLabel,
  pickColourWords,
  primaryLabel,
  saveWords,
  secondaryLabel,
  setByYouWords,
  uncolouredWords,
  whiteUntilSetWords,
} from "./words";

// The dashboard's Clubs tab (spec/15, The admin; #838; docs/design/approved/admin/1440-clubs.png):
// every club's two colours and shirt pattern, one with none first, and the picked club's to set.

type Club = PositionsQueue["clubs"][number];

/** A cell's sides, closer on a phone, where the row only just fits. */
const SIDES = "px-2 sm:px-3";

/** Who set the points, off a phone, which has no room: there the picked club's panel says it. */
const SET_BY_CELL = `${SIDES} text-left ${DESK_ONLY_CELL}`;

/** Words on the left, the points on the right. */
const headClassOf = (column: keyof typeof clubColumns) => (column === "setBy" ? SET_BY_CELL : column === "points" ? `${SIDES} text-right` : `${SIDES} text-left`);

export function ClubsTab({ seam }: { seam: AdminSeam }) {
  const queue = seam.useQueue();
  const [picked, pick] = useState<number | null>(null);
  const clubs = queue === undefined ? [] : [...queue.clubs.filter((club) => club.colours === null), ...queue.clubs.filter((club) => club.colours !== null)];
  const open = clubs.find((club) => club.clubId === picked) ?? clubs[0];
  const pointsOf = new Map((seam.useClubPoints() ?? []).map((row) => [row.clubId, row]));
  const openPoints = open === undefined ? undefined : pointsOf.get(open.clubId);
  return (
    <div className={PAGE_STACK}>
      {queue === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <div className={LIST_AND_PANEL}>
          <Panel title={clubsTitle} className="lg:col-span-2">
            <table aria-label={clubsTitle} className="w-full border-collapse">
              <ColumnHeads columns={clubColumns} classOf={headClassOf} unseen={["setBy"]} />
              <tbody>
                {clubs.map((club) => (
                  <PickRow key={club.clubId} picked={club === open}>
                    <th scope="row" className={`${SIDES} text-left font-normal`}>
                      <PickButton picked={club === open} label={pickClubLabel(club.name)} onPick={() => pick(club.clubId)}>
                        <span className="flex items-center gap-3 font-semibold">
                          <Shirt number={null} clubId={club.clubId} goalkeeper={false} size="size-5" />
                          {club.name}
                        </span>
                      </PickButton>
                    </th>
                    <ColourCell colour={club.colours?.primary} />
                    <ColourCell colour={club.colours?.secondary} />
                    <td className={club.colours === null ? `${SIDES} text-event` : SIDES}>{club.colours === null ? uncolouredWords : patternWords[club.colours.pattern]}</td>
                    <PointsCells points={pointsOf.get(club.clubId)} />
                  </PickRow>
                ))}
              </tbody>
            </table>
          </Panel>
          {/* Keyed on the club, so picking another starts from its colours and its total. */}
          {open !== undefined && (
            <div key={open.clubId} className={PAGE_STACK}>
              <ClubPanel club={open} seam={seam} />
              {openPoints !== undefined && <LeaguePointsPanel points={openPoints} seam={seam} />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** A club's league points, lilac with Sportmonks' beside them where he set them; empty for a club
 *  not in the table held. */
function PointsCells({ points }: { points: ClubPoints | undefined }) {
  const set = points !== undefined && points.setTo !== null;
  return (
    <>
      <td className={`${SIDES} text-right font-semibold ${set ? "text-overridden" : "text-figure"}`}>{points === undefined ? "" : shownPoints(points)}</td>
      <td className={`${SET_BY_CELL} text-soft`}>{set && setByYouWords(points.sportmonks)}</td>
    </>
  );
}

/** A colour's swatch and its code; a club with none is white until he sets it. */
function ColourCell({ colour }: { colour: string | undefined }) {
  return (
    <td className={SIDES}>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="size-4 border border-soft" style={{ backgroundColor: colour ?? UNSET_COLOURS.primary }} />
        <span className="text-soft">{colour ?? whiteUntilSetWords}</span>
      </span>
    </td>
  );
}

/** The picked club's colours and pattern, its shirt drawn as he picks them. */
function ClubPanel({ club, seam }: { club: Club; seam: AdminSeam }) {
  const change = useChange();
  const [primary, setPrimary] = useState(club.colours?.primary ?? "");
  const [secondary, setSecondary] = useState(club.colours?.secondary ?? "");
  const [pattern, setPattern] = useState<Pattern>(club.colours?.pattern ?? UNSET_COLOURS.pattern);
  const drawn = [{ clubId: club.clubId, primary: colourOr(primary, UNSET_COLOURS.primary), secondary: colourOr(secondary, UNSET_COLOURS.secondary), pattern }];
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change.run(() => seam.setClubColours(club.clubId, { primary, secondary, pattern }));
  }
  return (
    <Panel title={club.name} aside={club.colours === null && <span className="text-event">{uncolouredWords}</span>}>
      <form onSubmit={save} className={PANEL_BODY}>
        <ColourField id="colours-primary" label={primaryLabel} value={primary} onChange={setPrimary} />
        <ColourField id="colours-secondary" label={secondaryLabel} value={secondary} onChange={setSecondary} />
        <FieldRow label={patternLabel}>
          <Choice label={patternLabel} labelShown={false} name="colours-pattern" options={SHIRT_PATTERNS} words={patternWords} chosen={pattern} onChoose={setPattern} />
        </FieldRow>
        <span className="flex items-center justify-between">
          <ClubColoursProvider held={drawn}>
            <Shirt number={null} clubId={club.clubId} goalkeeper={false} size="size-16" />
          </ClubColoursProvider>
          <button type="submit" disabled={change.busy || !isColour(primary) || !isColour(secondary)} className="action">
            {saveWords}
          </button>
        </span>
        <Problem problem={change.problem} />
      </form>
    </Panel>
  );
}

/** A colour typed, or `fallback` until it is a whole one. */
const colourOr = (typed: string, fallback: string) => (isColour(typed) ? typed : fallback);

/** One colour: its picker, and a box for its code. */
function ColourField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (colour: string) => void }) {
  return (
    <FieldRow label={label} htmlFor={id}>
      <input id={id} type="color" value={colourOr(value, UNSET_COLOURS.primary).toLowerCase()} onChange={(event) => onChange(event.target.value)} className="min-h-tap min-w-tap" />
      <input
        type="text"
        aria-label={hexLabel(label)}
        placeholder={pickColourWords}
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        className="text-box w-32"
      />
    </FieldRow>
  );
}
