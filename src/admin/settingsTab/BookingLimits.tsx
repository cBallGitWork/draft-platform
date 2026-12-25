import { useState } from "react";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { Loading, Panel } from "../../ui/Panel";
import type { AdminSeam, BookingLimit, CompetitionBookingLimits } from "../seam";
import { loadingWords } from "../words";
import { NumberBox, SaveLine, useSave } from "./controls";
import {
  addBookingLimitWords,
  bookingLimitColumns,
  bookingLimitLabel,
  bookingLimitsHint,
  bookingLimitsTitle,
  noBookingLimitsWords,
  removeBookingLimitWords,
} from "./words";

// Each competition's booking limits, the admin's to edit (spec/05 S05.60): a table a competition, a
// row a limit, each competition saving on its own. The server says why a set is refused.

type Column = keyof typeof bookingLimitColumns;
type TypedLimit = Record<Exclude<Column, "remove">, string>;

const columnClass = (column: Column) => `px-3 ${column === "remove" ? "text-left" : "text-right"}`;
const typedOf = ({ bookings, banMatches, byClubMatch }: BookingLimit): TypedLimit => ({ bookings: String(bookings), banMatches: String(banMatches), byClubMatch: byClubMatch === undefined ? "" : String(byClubMatch) });
const limitOf = ({ bookings, banMatches, byClubMatch }: TypedLimit): BookingLimit => ({
  bookings: Number(bookings),
  banMatches: Number(banMatches),
  ...(byClubMatch.trim() !== "" && { byClubMatch: Number(byClubMatch) }),
});

export function BookingLimits({ seam }: { seam: AdminSeam }) {
  const competitions = seam.useBookingLimits();
  return (
    <Panel title={bookingLimitsTitle} aside={<span className="text-soft">{bookingLimitsHint}</span>}>
      {competitions === undefined ? <Loading>{loadingWords}</Loading> : competitions.map((each) => <CompetitionLimits key={each.competition} held={each} seam={seam} />)}
    </Panel>
  );
}

function CompetitionLimits({ held: { competition, name, limits }, seam }: { held: CompetitionBookingLimits; seam: AdminSeam }) {
  const saving = useSave();
  const [typed, setTyped] = useState(() => limits.map(typedOf));
  const type = (row: number, column: keyof TypedLimit, value: string) => setTyped((now) => now.map((limit, i) => (i === row ? { ...limit, [column]: value } : limit)));
  return (
    <form onSubmit={(event) => saving.save(event, () => seam.saveBookingLimits(competition, typed.map(limitOf)))} className="overflow-x-auto border-t border-panel-rule">
      {/* A phone too narrow for the boxes scrolls the form within itself, never the page. */}
      <table aria-label={name} className="w-full border-collapse">
        <caption className="px-3 pt-2 text-left font-semibold">{name}</caption>
        <ColumnHeads columns={bookingLimitColumns} classOf={columnClass} />
        <tbody>
          {typed.length === 0 && (
            <tr className="h-row border-t border-panel-rule">
              <td colSpan={4} className="px-3 text-soft">
                {noBookingLimitsWords}
              </td>
            </tr>
          )}
          {typed.map((limit, row) => (
            <tr key={row} className="h-row border-t border-panel-rule">
              {(["bookings", "banMatches", "byClubMatch"] as const).map((column) => (
                <td key={column} className={columnClass(column)}>
                  <NumberBox
                    id={`booking-limit-${competition}-${row}-${column}`}
                    label={bookingLimitLabel(name, row, column)}
                    value={limit[column]}
                    onChange={(value) => type(row, column, value)}
                    optional={column === "byClubMatch"}
                  />
                </td>
              ))}
              <td className={columnClass("remove")}>
                <button type="button" className="secondary-action lg:min-h-0 lg:py-1" onClick={() => setTyped((now) => now.filter((_, i) => i !== row))}>
                  {removeBookingLimitWords}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-3 p-3">
        <button type="button" className="secondary-action" onClick={() => setTyped((now) => [...now, { bookings: "", banMatches: "", byClubMatch: "" }])}>
          {addBookingLimitWords}
        </button>
        <SaveLine saving={saving} />
      </div>
    </form>
  );
}
