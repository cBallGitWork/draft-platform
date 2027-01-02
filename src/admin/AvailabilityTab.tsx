import { useId, useState } from "react";
import type { Availability, SidelineKind } from "../../convex/shared/playerAvailability";
import { AVAILABILITIES, SIDELINE_KINDS } from "../../convex/availability/availabilities";
import { Choice } from "../ui/Choice";
import { ClubShort } from "../ui/ClubName";
import { ColumnHeads } from "../ui/ColumnHeads";
import { FindPlayerPanel } from "../ui/FindPlayerPanel";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, PanelNote, Problem } from "../ui/Panel";
import { PositionChipRow, PositionChips } from "../ui/PositionChip";
import { useChange } from "../shared/useChange";
import type { AdminSeam, AvailabilityRow } from "./seam";
import {
  FEED_CHOICE,
  autoTeamReadsWords,
  availabilityChoiceLabel,
  availabilityChoiceWords,
  availabilityColumns,
  availabilityLoadingWords,
  availabilityToldWords,
  feedSaysWords,
  noneSetByHandWords,
  pickPlayerLabel,
  searchingWords,
  setByHandTitle,
  type AvailabilityChoice,
} from "./words";

/** Out is two choices, what keeps him out (S06.16). */
const CHOICES: readonly AvailabilityChoice[] = [FEED_CHOICE, ...SIDELINE_KINDS, ...AVAILABILITIES.filter((each) => each !== "out")];
const isSidelineKind = (choice: AvailabilityChoice): choice is SidelineKind => (SIDELINE_KINDS as readonly string[]).includes(choice);
/** What the admin set him to as a choice: his kind where he is out. */
const chosenOf = ({ set, setKind }: AvailabilityRow): AvailabilityChoice => setKind ?? (set === "out" ? "injury" : (set ?? FEED_CHOICE));
/** Every column is words, so every head sits on the left. */
const LEFT = () => "px-2 text-left";

/** Out and doubtful in the event colour, available as plain text (the approved picture). */
const availabilityClass = (availability: Availability) => (availability === "available" ? "" : "text-event");

/** The dashboard's Availability tab (#1209; spec/06 Availability, spec/15 The admin; the approved
 *  auto-team picture): find a player, or pick one of those set by hand over the feed; the picked
 *  one's panel says what the feed says and sets his, or gives him back to the feed. */
export function AvailabilityTab({ seam }: { seam: AdminSeam }) {
  const setByHand = seam.useSetByHand();
  const [picked, pick] = useState<number | null>(null);
  const shown = picked ?? setByHand?.[0]?.playerId ?? null;
  return (
    <div className={PAGE_STACK}>
      {setByHand === undefined ? (
        <Loading>{availabilityLoadingWords}</Loading>
      ) : (
        <div className="grid items-start gap-2 lg:grid-cols-3">
          <div className="flex flex-col gap-2 lg:col-span-2">
            <FindPlayer seam={seam} picked={shown} pick={pick} />
            <SetByHand rows={setByHand} picked={shown} pick={pick} />
          </div>
          {shown !== null && <PlayerAvailability key={shown} playerId={shown} seam={seam} pick={pick} />}
        </div>
      )}
    </div>
  );
}

/** Search by name; a player found opens his panel. */
function FindPlayer({ seam, picked, pick }: { seam: AdminSeam; picked: number | null; pick: (code: number) => void }) {
  const [text, setText] = useState("");
  const found = seam.useFoundPlayers(text);
  return (
    <FindPlayerPanel text={text} onText={setText} found={found}>
      {(player) => (
        <li key={player.playerId} className="border-b border-panel-rule px-3">
          <button type="button" aria-pressed={picked === player.playerId} onClick={() => pick(player.playerId)} className="min-h-tap text-left font-semibold lg:min-h-row">
            {player.fullName}
          </button>
        </li>
      )}
    </FindPlayerPanel>
  );
}

/** Every player set by hand: his positions, the feed's and what he is set to; a row opens his panel. */
function SetByHand({ rows, picked, pick }: { rows: readonly AvailabilityRow[]; picked: number | null; pick: (code: number) => void }) {
  return (
    <Panel title={setByHandTitle}>
      {rows.length === 0 ? (
        <PanelNote>{noneSetByHandWords}</PanelNote>
      ) : (
        <table aria-label={setByHandTitle} className="w-full border-collapse">
          <ColumnHeads columns={availabilityColumns} classOf={LEFT} />
          <tbody>
            {rows.map((row) => {
              const current = row.playerId === picked;
              return (
                <tr key={row.playerId} className={`h-row border-t border-panel-rule${current ? " bg-row-picked shadow-current-edge" : ""}`}>
                  <td className="px-2">
                    <span className="flex gap-1">
                      <PositionChips positions={row.positions} />
                    </span>
                  </td>
                  <th scope="row" className="px-2 text-left font-normal">
                    <button type="button" aria-pressed={current} aria-label={pickPlayerLabel(row)} onClick={() => pick(row.playerId)} className="min-h-tap text-left lg:min-h-0">
                      <span className="font-semibold">{row.name}</span> <ClubShort club={{ name: row.clubName, shortName: row.clubShortName }} className="text-soft" />
                    </button>
                  </th>
                  <td className={`px-2 ${availabilityClass(row.feed)}`}>{availabilityToldWords(row.feed, row.feedKind)}</td>
                  <td className={`px-2 font-semibold ${row.set === null ? "" : availabilityClass(row.set)}`}>{row.set === null ? null : availabilityToldWords(row.set, row.setKind)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/** The picked player's panel: what the feed says, and his availability, the feed's or one set by hand. */
function PlayerAvailability({ playerId, seam, pick }: { playerId: number; seam: AdminSeam; pick: (code: number) => void }) {
  const change = useChange();
  const row = seam.useAvailabilityOf(playerId);
  const name = useId();
  if (row === undefined) return <Loading>{searchingWords}</Loading>;
  return (
    <Panel
      title={row.name}
      aside={
        <span className="flex items-center gap-2 text-soft">
          <PositionChipRow positions={row.positions} /> <ClubShort club={{ name: row.clubName, shortName: row.clubShortName }} />
        </span>
      }
    >
      <p className="flex justify-between border-b border-panel-rule px-3 py-2">
        <span className="font-semibold">{feedSaysWords}</span>
        <span className={availabilityClass(row.feed)}>{availabilityToldWords(row.feed, row.feedKind)}</span>
      </p>
      <div className={PANEL_BODY}>
        <Choice
          label={availabilityChoiceLabel}
          name={name}
          options={CHOICES}
          words={availabilityChoiceWords}
          chosen={chosenOf(row)}
          disabled={change.busy}
          onChoose={(choice) => {
            // Picked, so his panel stays up once he is off the list of those set by hand.
            pick(playerId);
            void change.run(() =>
              choice === FEED_CHOICE ? seam.setAvailability(playerId, null) : isSidelineKind(choice) ? seam.setAvailability(playerId, "out", choice) : seam.setAvailability(playerId, choice),
            );
          }}
        />
        <Problem problem={change.problem} />
        <p className="text-soft">{autoTeamReadsWords}</p>
      </div>
    </Panel>
  );
}
