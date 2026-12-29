import { useState } from "react";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { CloseButton, Loading, Panel } from "../../ui/Panel";
import type { AdminSeam, BookingLimit, CompetitionBookingLimits } from "../seam";
import { loadingWords } from "../words";
import { NumberBox, SaveLine, useSave } from "./controls";
import {
  addBookingLimitWords,
  anyMatchWords,
  bookingLimitColumns,
  bookingLimitLabel,
  bookingLimitsOvertakenWords,
  bookingLimitsTitle,
  noBookingLimitsWords,
  removeBookingLimitLabel,
} from "./words";

// Each competition's booking limits, the admin's to edit (spec/05 S05.60): a table a competition, a
// row a limit, each competition saving on its own once something has changed
// (docs/design/approved/admin/1440-settings.png). The server says why a set is refused.

type Column = keyof typeof bookingLimitColumns;
type TypedLimit = Record<Exclude<Column, "remove">, string>;

const columnClass = (column: Column) => `px-3 text-right lg:whitespace-nowrap ${column === "remove" ? "w-full" : ""}`;
const typedOf = ({ bookings, banMatches, byClubMatch }: BookingLimit): TypedLimit => ({ bookings: String(bookings), banMatches: String(banMatches), byClubMatch: byClubMatch === undefined ? "" : String(byClubMatch) });
const limitOf = ({ bookings, banMatches, byClubMatch }: TypedLimit): BookingLimit => ({
  bookings: Number(bookings),
  banMatches: Number(banMatches),
  ...(byClubMatch.trim() !== "" && { byClubMatch: Number(byClubMatch) }),
});

export function BookingLimits({ seam }: { seam: AdminSeam }) {
  const competitions = seam.useBookingLimits();
  return (
    <Panel title={bookingLimitsTitle}>
      {competitions === undefined ? <Loading>{loadingWords}</Loading> : competitions.map((each) => <CompetitionLimits key={each.competition} held={each} seam={seam} />)}
    </Panel>
  );
}

function CompetitionLimits({ held: { competition, name, limits }, seam }: { held: CompetitionBookingLimits; seam: AdminSeam }) {
  const saving = useSave();
  // His rows and the live set he started them from; untouched, the rows follow the live set (#4356).
  const [edit, setEdit] = useState<{ from: readonly BookingLimit[]; typed: TypedLimit[] } | null>(null);
  const typed = edit?.typed ?? limits.map(typedOf);
  const setTyped = (change: (now: TypedLimit[]) => TypedLimit[]) => setEdit((now) => ({ from: now?.from ?? limits, typed: change(now?.typed ?? limits.map(typedOf)) }));
  const type = (row: number, column: keyof TypedLimit, value: string) => setTyped((now) => now.map((limit, i) => (i === row ? { ...limit, [column]: value } : limit)));
  const wanted = typed.map(limitOf);
  const unchanged = JSON.stringify(wanted) === JSON.stringify(limits.map(typedOf).map(limitOf));
  const overtaken = edit !== null && JSON.stringify(edit.from) !== JSON.stringify(limits);
  const send = () => (overtaken ? Promise.resolve(bookingLimitsOvertakenWords) : seam.saveBookingLimits(competition, wanted));
  return (
    <form onSubmit={(event) => saving.save(event, send, () => setEdit(null))} className="overflow-x-auto border-t border-panel-rule">
      <h3 className="px-3 py-1 font-semibold">{name}</h3>
      {typed.length > 0 && (
        <table aria-label={name} className="w-full border-collapse">
          <ColumnHeads columns={bookingLimitColumns} classOf={columnClass} />
          <tbody>
            {typed.map((limit, row) => (
              <tr key={row} className="h-row border-t border-panel-rule">
                {(["bookings", "banMatches", "byClubMatch"] as const).map((column) => (
                  <td key={column} className={columnClass(column)}>
                    <NumberBox
                      id={`booking-limit-${competition}-${row}-${column}`}
                      label={bookingLimitLabel(name, row, column)}
                      value={limit[column]}
                      onChange={(value) => type(row, column, value)}
                      {...(column === "byClubMatch" && { optional: true, placeholder: anyMatchWords })}
                    />
                  </td>
                ))}
                <td className={columnClass("remove")}>
                  <CloseButton label={removeBookingLimitLabel(name, row, limit.bookings)} close={() => setTyped((now) => now.filter((_, i) => i !== row))} className="text-soft lg:min-h-0" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 p-3">
        {typed.length === 0 && <span className="mr-auto text-soft">{noBookingLimitsWords}</span>}
        <button type="button" className="secondary-action" onClick={() => setTyped((now) => [...now, { bookings: "", banMatches: "", byClubMatch: "" }])}>
          {addBookingLimitWords}
        </button>
        {(typed.length > 0 || !unchanged) && <SaveLine saving={saving} idle={unchanged} />}
      </div>
    </form>
  );
}
