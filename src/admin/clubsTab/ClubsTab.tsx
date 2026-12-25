import { useState, type FormEvent } from "react";
import { isColour, SHIRT_PATTERNS, UNSET_COLOURS, type Pattern } from "../../../convex/football/clubs/clubColours";
import { ClubColoursProvider } from "../../ui/clubColours";
import { useChange } from "../../shared/useChange";
import { Choice } from "../../ui/Choice";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, Problem } from "../../ui/Panel";
import { Shirt } from "../../ui/pitch/Shirt";
import { FieldRow, LIST_AND_PANEL } from "../fields";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { AdminSeam, PositionsQueue } from "../seam";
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
  uncolouredWords,
  whiteUntilSetWords,
} from "./words";

// The dashboard's Clubs tab (spec/15, The admin; #838; docs/design/approved/admin/1440-clubs.png):
// every club's two colours and shirt pattern, one with none first, and the picked club's to set.

type Club = PositionsQueue["clubs"][number];

const LEFT = () => "px-3 text-left";

export function ClubsTab({ seam }: { seam: AdminSeam }) {
  const queue = seam.useQueue();
  const [picked, pick] = useState<number | null>(null);
  const clubs = queue === undefined ? [] : [...queue.clubs.filter((club) => club.colours === null), ...queue.clubs.filter((club) => club.colours !== null)];
  const open = clubs.find((club) => club.code === picked) ?? clubs[0];
  return (
    <div className={PAGE_STACK}>
      {queue === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <div className={LIST_AND_PANEL}>
          <Panel title={clubsTitle} className="lg:col-span-2">
            <table aria-label={clubsTitle} className="w-full border-collapse">
              <ColumnHeads columns={clubColumns} classOf={LEFT} />
              <tbody>
                {clubs.map((club) => (
                  <PickRow key={club.code} picked={club === open}>
                    <th scope="row" className="px-3 text-left font-normal">
                      <PickButton picked={club === open} label={pickClubLabel(club.name)} onPick={() => pick(club.code)}>
                        <span className="flex items-center gap-3 font-semibold">
                          <Shirt number={null} clubCode={club.code} goalkeeper={false} size="size-5" />
                          {club.name}
                        </span>
                      </PickButton>
                    </th>
                    <ColourCell colour={club.colours?.primary} />
                    <ColourCell colour={club.colours?.secondary} />
                    <td className={club.colours === null ? "px-3 text-event" : "px-3"}>{club.colours === null ? uncolouredWords : patternWords[club.colours.pattern]}</td>
                  </PickRow>
                ))}
              </tbody>
            </table>
          </Panel>
          {/* Keyed on the club, so picking another starts from its colours. */}
          {open !== undefined && <ClubPanel key={open.code} club={open} seam={seam} />}
        </div>
      )}
    </div>
  );
}

/** A colour's swatch and its code; a club with none is white until he sets it. */
function ColourCell({ colour }: { colour: string | undefined }) {
  return (
    <td className="px-3">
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
  const drawn = [{ code: club.code, primary: colourOr(primary, UNSET_COLOURS.primary), secondary: colourOr(secondary, UNSET_COLOURS.secondary), pattern }];
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change.run(() => seam.setClubColours(club.code, { primary, secondary, pattern }));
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
            <Shirt number={null} clubCode={club.code} goalkeeper={false} size="size-16" />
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
