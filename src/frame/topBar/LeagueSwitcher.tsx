import { Link, useRouter, useRouterState, type RouterHistory } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import type { Session } from "../../signIn/seam";
import { ESCAPE_KEY, KEY_DOWN, POINTER_DOWN } from "../../shared/browserEvents";
import type { LeaguesSeam } from "../../leagues/seam";
import { LEAGUES_PATH } from "../../leagues/paths";
import { LEAGUES_TITLE, rolesWords } from "../../leagues/words";
import { useChange } from "../../shared/useChange";
import { LeaveLeague } from "./LeaveLeague";
import { Problem, TOP_BAR_GIVES } from "../../ui/Panel";
import { HOME_PATH } from "../menu";
import { allLeaguesWords, currentLeagueLabel } from "../words";

// On a phone the league takes its own row under the name, Continue and Sign out, above the menu.
// On the desk a long name is cut before the bar wraps.
const placementClasses = `order-last w-full border-t border-bar-rule lg:order-none lg:w-auto lg:basis-bar-league lg:border-t-0 lg:border-l ${TOP_BAR_GIVES}`;
const toggleClasses =
  "flex min-h-tap w-full items-center justify-between gap-2 px-4 text-lead font-semibold hover:bg-stepper lg:px-3 aria-expanded:bg-stepper";
const choiceClasses =
  "flex min-h-tap w-full flex-col justify-center px-3 py-1 text-left text-soft hover:text-fact " +
  "aria-current:text-fact aria-current:shadow-current-edge";

/** The top bar's league (spec/13, Several leagues): for someone in several, a list to switch
 *  between them; for someone in one, its name. The admin's list holds every league he oversees
 *  too (S01.2). A manager's list ends with leaving the league they're in (spec/13, Leaving), so
 *  it opens for a manager in one league too. */
export function LeagueSwitcher({
  session,
  switchLeague,
  leaveLeague,
}: {
  session: Session;
  switchLeague: LeaguesSeam["switchLeague"];
  leaveLeague: LeaguesSeam["leaveLeague"];
}) {
  const [open, setOpen] = useState(false);
  useFollowLeague(session.signedIn ? session.currentLeagueId : null);
  const { busy: switching, problem, run, clear } = useChange();
  const listId = useId();
  const switcher = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  // Escape, or a tap anywhere else, closes the list.
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== ESCAPE_KEY) return;
      setOpen(false);
      toggle.current?.focus();
    };
    const closeOutside = (event: PointerEvent) => {
      if (!switcher.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener(KEY_DOWN, closeOnEscape);
    document.addEventListener(POINTER_DOWN, closeOutside);
    return () => {
      document.removeEventListener(KEY_DOWN, closeOnEscape);
      document.removeEventListener(POINTER_DOWN, closeOutside);
    };
  }, [open]);

  if (!session.signedIn) return null;
  // The server's list (#207), never judged again here: a league being deleted is frozen, so its
  // commissioner sees it on "Your leagues", never here.
  const theirs = session.leagues.filter((league) => session.switchableLeagueIds.includes(league.leagueId));
  const current = theirs.find((league) => league.leagueId === session.currentLeagueId);
  // signIn/account:signedInAs names one of theirs whenever they have any, and the frame is only theirs then.
  if (!current) throw new Error(`The league the app is in, ${session.currentLeagueId}, isn't one of ${session.email}'s`);

  const teamName = current.teamName;
  // Its full name on hover, for when it's cut.
  const name = (
    <span title={current.name} className="truncate">
      {current.name}
    </span>
  );
  if (theirs.length === 1 && teamName === null) {
    return <span className={`flex min-h-tap items-center px-4 text-lead font-semibold lg:px-3 ${placementClasses}`}>{name}</span>;
  }

  const switchTo = async (leagueId: Id<"leagues">) => {
    if (leagueId !== current.leagueId && !(await run(() => switchLeague(leagueId)))) return;
    // The picked choice goes with the list, so keyboard focus goes back to the toggle, as on Escape.
    setOpen(false);
    toggle.current?.focus();
  };

  return (
    <div ref={switcher} className={`relative ${placementClasses}`}>
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          clear();
          setOpen(!open);
        }}
        className={toggleClasses}
      >
        <span className="sr-only lg:not-sr-only lg:text-data lg:font-normal lg:text-soft">{currentLeagueLabel}</span> {name}
        <svg aria-hidden="true" viewBox="0 0 10 6" className="h-caret-height w-caret-width shrink-0 fill-current">
          <path d="M0 0h10L5 6z" />
        </svg>
      </button>
      {open && (
        <div id={listId} className="absolute top-full left-0 z-10 w-full bg-panel-solid shadow-bevel-panel lg:w-league-list">
          <Problem problem={problem} />
          <ul aria-label={LEAGUES_TITLE}>
            {theirs.map((league) => (
              <li key={league.leagueId} className="border-b border-panel-rule">
                <LeagueChoice league={league} isCurrent={league === current} disabled={switching} onChoose={switchTo} />
              </li>
            ))}
          </ul>
          <Link to={LEAGUES_PATH} onClick={() => setOpen(false)} className="flex min-h-tap items-center px-3">
            {allLeaguesWords}
          </Link>
          {teamName !== null && (
            <LeaveLeague league={current} teamName={teamName} leaveLeague={leaveLeague} onLeft={() => setOpen(false)} />
          )}
        </div>
      )}
    </div>
  );
}

/** The address's search that names something in one league: Trades' offer, and Scouting's man being
 *  replaced, his position and the scout's report (#4761). */
const ONE_LEAGUES_SEARCH = ["offer", "replacing", "position", "report"] as const;

/** The league each of a tab's history entries was last shown in, by the router's key for it (#4840).
 *  Held by the history, as the top bar is drawn afresh on a switch; gone on a reload. */
const shownInByHistory = new WeakMap<RouterHistory, Map<string, Id<"leagues">>>();

/** Records the entry `history` is on as shown in `leagueId`, answering the league it was last shown in before. */
function lastShownIn(history: RouterHistory, leagueId: Id<"leagues">) {
  const entry = history.location.state.__TSR_key;
  if (entry === undefined) return undefined;
  const shownIn = shownInByHistory.get(history) ?? new Map<string, Id<"leagues">>();
  shownInByHistory.set(history, shownIn);
  const last = shownIn.get(entry);
  shownIn.set(entry, leagueId);
  return last;
}

/** Takes a page whose address belongs to another league to the one in the top bar, so the two never
 *  name two (S16.1), whenever either changes: a page reached by Back, opened by its address or switched
 *  in this tab. A tab keeps its own league when another tab switches (`src/leagues/tabLeague.ts`,
 *  #4456), so only those move it. The same page there, or League home from another
 *  team's page, as that team isn't in it. A matchup's team is in the league just left (`from`), so on
 *  a switch its address drops the team and which of its games, and opens the person's own. Any other
 *  page follows the current league by itself. The address is replaced, so Back doesn't return to the
 *  old league's page. A switch also drops what the address picked in the league just left, as a
 *  reload or Back would believe it in the new one (#4761), and so does Back to an entry last shown
 *  in another league, as when the switch was made on another page (#4840). An entry never shown in
 *  this tab, such as a letter's link, keeps them. */
function useFollowLeague(picked: Id<"leagues"> | null) {
  const router = useRouter();
  const shown = useRouterState({ select: (state) => state.resolvedLocation?.href });
  const before = useRef(picked);
  useEffect(() => {
    const from = before.current;
    before.current = picked;
    if (picked === null) return;
    const last = lastShownIn(router.history, picked);
    const switched = (from !== null && from !== picked) || (last !== undefined && last !== picked);
    const page = router.state.matches.at(-1);
    const params: { leagueId?: string; teamId?: string } = page?.params ?? {};
    const search: { league?: string; team?: string } & Record<string, unknown> = page?.search ?? {};
    const named = params.leagueId ?? search.league ?? (search.team === undefined ? undefined : from);
    const elsewhere = named !== undefined && named !== null && named !== picked;
    const leftBehind = switched && ONE_LEAGUES_SEARCH.some((key) => search[key] !== undefined);
    if (!elsewhere && !leftBehind) return;
    if (elsewhere && params.teamId !== undefined) return void router.navigate({ to: HOME_PATH, replace: true });
    void router.navigate({
      to: ".",
      params: (kept) => (params.leagueId === undefined ? kept : { ...kept, leagueId: picked }),
      search: (kept) => ({
        ...kept,
        ...(leftBehind ? Object.fromEntries(ONE_LEAGUES_SEARCH.map((key) => [key, undefined])) : {}),
        league: search.league === undefined ? undefined : picked,
        team: undefined,
        game: undefined,
      }),
      replace: true,
    });
  }, [picked, shown, router]);
}

/** One of the person's leagues, with their team in it, or their part when they run none. */
function LeagueChoice({
  league,
  isCurrent,
  disabled,
  onChoose,
}: {
  league: LeagueSummary;
  isCurrent: boolean;
  disabled: boolean;
  onChoose: (leagueId: Id<"leagues">) => void;
}) {
  return (
    <button
      type="button"
      aria-current={isCurrent || undefined}
      disabled={disabled}
      onClick={() => onChoose(league.leagueId)}
      className={choiceClasses}
    >
      <span className="text-lead font-semibold">{league.name}</span>
      <span className="text-muted">{league.teamName ?? rolesWords(league.roles)}</span>
    </button>
  );
}
