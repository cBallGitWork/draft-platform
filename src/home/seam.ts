// The seam for league home (#387): what the screen reads. Convex fills it in live (liveHome.ts);
// the preview and the tests hand the screen their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueHome } from "../../convex/home/leagueHome";
import type { LeagueNews, NewsMove, NewsPlayer } from "../../convex/home/leagueNews";
import type { CalendarEvent } from "../../convex/home/calendar";
import type { RunLeagueJobs } from "../../convex/home/runLeague";
import type { FlaggedStarter } from "../../convex/home/yourGameweek";
import type { MailSeam } from "../mail/seam";
import type { SquadSeam } from "../myTeam/squad/seam";

export type { CalendarEvent, LeagueHome, LeagueNews, NewsMove, NewsPlayer, RunLeagueJobs };
/** A UK month, `month` 1 for January: the one the Calendar tab shows. */
export type CalendarMonth = { year: number; month: number };
export type Recap = NonNullable<LeagueHome["recap"]>;

/** What a page of the News tab asks for: the moves below `before` (null for the newest), of one
 *  team and of one kind when not null. */
export type NewsAsked = { before: LeagueNews["older"]; teamId: Id<"teams"> | null; kind: NewsMove["kind"] | null };

/** League home's Mail panel reads what My team's Squad tab's does: the newest letters, never every
 *  letter (#211). */
export type HomeSeam = Pick<SquadSeam, "useLatestMail"> & {
  /** League home at the minute `now`, live (a hook): undefined while it loads. */
  useLeagueHome(leagueId: Id<"leagues">, now: number): LeagueHome | undefined;
  /** The gameweek League home shows at the minute `now`, alone, for the plate over its other tabs,
   *  live (a hook): undefined while it loads, null with none. */
  useGameweek(leagueId: Id<"leagues">, now: number): number | null | undefined;
  /** What needs whoever runs the league at the minute `now` (S12.17), asked only for them, live (a
   *  hook): undefined while it loads. */
  useRunLeagueJobs(leagueId: Id<"leagues">, now: number): RunLeagueJobs | undefined;
  /** The reader's doubtful or out starters at the minute `now`, in the lineup of the next gameweek
   *  still to lock, for Home's and Mail's Needs you and Continue (S16.7, S16.8, #4347), live (a
   *  hook): undefined while they load. */
  useFlaggedStarters(leagueId: Id<"leagues">, now: number): readonly FlaggedStarter[] | undefined;
  /** The league's recap of the gameweek, whole, or its latest written with no gameweek (#1967),
   *  live (a hook): undefined while it loads, null while there is none. */
  useRecap(leagueId: Id<"leagues">, gameweek: number | undefined): Recap | null | undefined;
  /** A page of the News tab's moves (#1356), live (a hook): undefined while it loads. */
  useLeagueNews(leagueId: Id<"leagues">, asked: NewsAsked): LeagueNews | undefined;
  /** The league's events in a UK month, in time order (#2683), live (a hook): undefined while it
   *  loads. */
  useCalendarMonth(leagueId: Id<"leagues">, month: CalendarMonth): CalendarEvent[] | undefined;
  /** Run the league's ask to be commissioner in a league with none (spec/01 S01.2), Mail's (a hook). */
  useAskToRun(): MailSeam["askToBeCommissioner"];
};
