import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { DAY_MS } from "../../convex/shared/time";
import { ukDayOf } from "../../convex/shared/ukDays";
import { nextGlyph, previousGlyph } from "../shared/controls/words";
import { ukTimeOfDayWords } from "../shared/when/words";
import { useMinute } from "../shared/useMinute";
import { Loading, Panel } from "../ui/Panel";
import { HomeSection } from "./HomeSection";
import type { CalendarEvent, CalendarMonth, HomeSeam } from "./seam";
import { calendarEventWords, calendarLoadingWords, dayNameWords, monthWords, todayWords, ukTimeWords, weekdayHeadWords } from "./words";

// League home's Calendar tab (#2683; spec/12 S12.24; docs/design/approved/home/, The Calendar tab):
// a UK month as FM's month grid, Monday first, six weeks, each day holding the league's deadlines,
// the draft and the waiver runs at their UK times. Today has the current edge; days gone and other
// months' days are dimmed. ◄ and ► step a month, Today comes back; a day opens nothing.

const firstDayOf = ({ year, month }: CalendarMonth) => Date.UTC(year, month - 1, 1);
const monthOf = (day: number): CalendarMonth => ({ year: new Date(day).getUTCFullYear(), month: new Date(day).getUTCMonth() + 1 });
const monthAfter = (month: CalendarMonth, by: number) => monthOf(Date.UTC(month.year, month.month - 1 + by, 1));
const WEEKS = 6;
/** ◄ and ►: CM's stepper squares (plate.md, Colour roles: stepper). */
const STEP = "min-h-tap min-w-tap bg-stepper font-bold hover:bg-plate lg:min-h-row lg:min-w-row";

/** The grid's days: from the Monday on or before the month's first, six weeks of them. */
function daysOf(month: CalendarMonth): number[] {
  const first = firstDayOf(month);
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY_MS;
  return Array.from({ length: WEEKS * 7 }, (_, index) => start + index * DAY_MS);
}

export function CalendarPage({ league, seam }: { league: LeagueSummary; seam: HomeSeam }) {
  const now = useMinute();
  const today = ukDayOf(now);
  const gameweek = seam.useGameweek(league.leagueId, now);
  const [shown, show] = useState<CalendarMonth>(() => monthOf(today));
  const events = seam.useCalendarMonth(league.leagueId, shown);
  // The grid's first and last week reach into the months either side: their events show there too.
  const before = seam.useCalendarMonth(league.leagueId, monthAfter(shown, -1));
  const after = seam.useCalendarMonth(league.leagueId, monthAfter(shown, 1));
  const byDay = new Map<number, CalendarEvent[]>();
  for (const event of [...(before ?? []), ...(events ?? []), ...(after ?? [])]) {
    byDay.set(ukDayOf(event.at), [...(byDay.get(ukDayOf(event.at)) ?? []), event]);
  }
  const days = daysOf(shown);
  const step = (by: number) => monthWords(firstDayOf(monthAfter(shown, by)));
  return (
    <HomeSection league={league} gameweek={gameweek}>
      <Panel
        title={monthWords(firstDayOf(shown))}
        aside={
          <div className="flex grow items-center gap-2 pl-2">
            <span className="text-soft">{ukTimeWords}</span>
            <div className="ml-auto flex items-stretch">
              <button type="button" aria-label={step(-1)} onClick={() => show(monthAfter(shown, -1))} className={STEP}>
                <span aria-hidden="true">{previousGlyph}</span>
              </button>
              <button type="button" onClick={() => show(monthOf(today))} className="min-h-tap px-3 lg:min-h-row">
                {todayWords}
              </button>
              <button type="button" aria-label={step(1)} onClick={() => show(monthAfter(shown, 1))} className={STEP}>
                <span aria-hidden="true">{nextGlyph}</span>
              </button>
            </div>
          </div>
        }
      >
        {events === undefined ? (
          <Loading className="bg-panel px-3 py-2">{calendarLoadingWords}</Loading>
        ) : (
          <div role="grid" aria-label={monthWords(firstDayOf(shown))} className="relative overflow-x-auto">
            <div role="row" className="grid min-w-max grid-cols-7 gap-px bg-head font-semibold text-ground lg:min-w-0">
              {days.slice(0, 7).map((day) => (
                <div key={day} role="columnheader" className="px-2.5 py-0.5">
                  {weekdayHeadWords(day)}
                </div>
              ))}
            </div>
            {Array.from({ length: WEEKS }, (_, week) => (
              <div key={week} role="row" className="mt-px grid min-w-max grid-cols-7 gap-px bg-ground lg:min-w-0">
                {days.slice(week * 7, week * 7 + 7).map((day) => (
                  <Day key={day} day={day} today={today} inMonth={monthOf(day).month === shown.month} events={byDay.get(day) ?? []} />
                ))}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </HomeSection>
  );
}

const EVENT_CLASSES = { deadline: "font-semibold", draft: "font-semibold", waiverRun: "text-muted" } as const satisfies Record<CalendarEvent["kind"], string>;

function Day({ day, today, inMonth, events }: { day: number; today: number; inMonth: boolean; events: readonly CalendarEvent[] }) {
  const isToday = day === today;
  const dimmed = !inMonth || day < today;
  return (
    <div
      role="gridcell"
      aria-current={isToday ? "date" : undefined}
      className={`min-h-28 min-w-28 bg-panel px-2.5 pt-1.5 pb-2 ${isToday ? "shadow-current-day" : "shadow-panel-top"}`}
    >
      <div className="flex items-baseline gap-2 text-lead">
        {/* The day's full name is read out with what it holds, the number alone is seen. */}
        <span className="sr-only">{dayNameWords(day)}</span>
        <span aria-hidden="true" className={isToday ? "font-bold" : dimmed ? "text-muted" : "font-semibold text-soft"}>
          {new Date(day).getUTCDate()}
        </span>
        {isToday && <span className="text-data font-semibold">{todayWords}</span>}
      </div>
      {/* A dimmed day's events take the muted colour, never a fade, so they keep their contrast. */}
      {events.map((event) => (
        <div key={`${event.kind}-${event.at}`} className={`flex gap-2 ${dimmed ? "text-muted" : ""}`}>
          <span className={EVENT_CLASSES[event.kind]}>{event.kind === "deadline" ? calendarEventWords.deadline(event.gameweek) : calendarEventWords[event.kind]}</span>
          <span className={`ml-auto ${dimmed ? "" : "text-soft"}`}>{ukTimeOfDayWords(event.at)}</span>
        </div>
      ))}
    </div>
  );
}
