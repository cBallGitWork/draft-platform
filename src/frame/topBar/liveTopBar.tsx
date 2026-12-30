import { useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { lineupDueAt } from "../../../convex/lineup/lineupDueAt";
import { liveHome } from "../../home/liveHome";
import { useMinute } from "../../shared/useMinute";
import { starterOnContinueWords } from "../../shared/words";
import { nextStep, type TopBarState, type WaitingLetter } from "./topBarState";

/** A league's latest answer to whether the manager's lineup is due. */
type LineupDueAnswer = { leagueId: Id<"leagues">; due: boolean };

/** The top bar filled in by Convex: Mail's unread count (useLiveMail's), whether the manager's
 *  lineup in the league the app is in is due, his pending claims there, and the newest letter there
 *  waiting on him and his first doubtful or out starter (Mail's Needs you, S12.21), and whether his
 *  draft pick is on the clock there (S12.67). `watch` must be rendered: it reads the times the lineup is due by, which
 *  take no minute (#2005), and judges them at the minute it holds itself, so the shell re-renders
 *  only when the answer changes, never each minute. Due only by the league's latest answer: not with
 *  no league, nor before the league first answers; while new times load, the last answer stands. */
export function useLiveTopBar(unreadMail: number, leagueId: Id<"leagues"> | null): { topBar: TopBarState; watch: ReactNode } {
  const [answer, setAnswer] = useState<LineupDueAnswer | null>(null);
  const [claims, setClaims] = useState<CountAnswer | null>(null);
  const [needsYou, setNeedsYou] = useState<WaitingAnswer | null>(null);
  const [flagged, setFlagged] = useState<StarterAnswer | null>(null);
  const [onTheClock, setOnTheClock] = useState<PickAnswer | null>(null);
  const pickNow = onTheClock !== null && onTheClock.leagueId === leagueId && onTheClock.yours;
  const lineupDue = answer !== null && answer.leagueId === leagueId && answer.due;
  const pendingClaims = countIn(claims, leagueId);
  const waiting = needsYou !== null && needsYou.leagueId === leagueId ? needsYou.letter : null;
  const starter = flagged !== null && flagged.leagueId === leagueId ? flagged.starter : null;
  const topBar = useMemo(
    () => ({ unreadMail, next: nextStep({ pickNow, unreadMail, lineupDue, waiting, starter }), pendingClaims }),
    [pickNow, unreadMail, lineupDue, waiting, starter, pendingClaims],
  );
  // The same answer again keeps the state as it was, so the shell doesn't re-render for it.
  const onAnswer = useCallback(
    (next: LineupDueAnswer) => setAnswer((last) => (last?.leagueId === next.leagueId && last.due === next.due ? last : next)),
    [],
  );
  const onClaims = useCallback((next: CountAnswer) => setClaims((last) => sameCount(last, next)), []);
  const onNeedsYou = useCallback((next: WaitingAnswer) => setNeedsYou((last) => sameWaiting(last, next)), []);
  const onStarter = useCallback(
    (next: StarterAnswer) => setFlagged((last) => (last?.leagueId === next.leagueId && last.starter === next.starter ? last : next)),
    [],
  );
  const onPick = useCallback(
    (next: PickAnswer) => setOnTheClock((last) => (last?.leagueId === next.leagueId && last.yours === next.yours ? last : next)),
    [],
  );
  const watch =
    leagueId === null ? null : (
      <>
        <LineupDueWatch key={leagueId} leagueId={leagueId} onAnswer={onAnswer} onStarter={onStarter} />
        <CountWatch key={`claims-${leagueId}`} query={api.waivers.waiverClaims.countMine} leagueId={leagueId} onAnswer={onClaims} />
        <NeedsYouWatch key={`needs-you-${leagueId}`} leagueId={leagueId} onAnswer={onNeedsYou} />
        <PickWatch key={`pick-${leagueId}`} leagueId={leagueId} onAnswer={onPick} />
      </>
    );
  return { topBar, watch };
}

/** A league's latest answer to whether the manager's own pick is on the clock there (S12.67). */
type PickAnswer = { leagueId: Id<"leagues">; yours: boolean };

/** Whether his pick is on the clock in the league's draft (`api.draft.draftBoard.yourPickNow`). No
 *  answer while it loads; no for anyone who runs no team there. */
function PickWatch({ leagueId, onAnswer }: { leagueId: Id<"leagues">; onAnswer: (answer: PickAnswer) => void }) {
  const yours = useQuery(api.draft.draftBoard.yourPickNow, { leagueId });
  useEffect(() => {
    if (yours !== undefined) onAnswer({ leagueId, yours });
  }, [yours, leagueId, onAnswer]);
  return null;
}

/** A league's latest count of something of the manager's: his pending claims. */
type CountAnswer = { leagueId: Id<"leagues">; count: number };
type CountQuery = FunctionReference<"query", "public", { leagueId: Id<"leagues"> }, number>;

/** The count in the league the app is in: none before that league first answers. */
const countIn = (answer: CountAnswer | null, leagueId: Id<"leagues"> | null) => (answer !== null && answer.leagueId === leagueId ? answer.count : 0);
/** The same answer again keeps the state as it was, so the shell doesn't re-render for it. */
const sameCount = (last: CountAnswer | null, next: CountAnswer) => (last?.leagueId === next.leagueId && last.count === next.count ? last : next);

function CountWatch({ query, leagueId, onAnswer }: { query: CountQuery; leagueId: Id<"leagues">; onAnswer: (answer: CountAnswer) => void }) {
  const count = useQuery(query, { leagueId });
  useEffect(() => {
    if (count !== undefined) onAnswer({ leagueId, count });
  }, [count, leagueId, onAnswer]);
  return null;
}

/** A league's latest answer to which letter, newest first, waits on the manager there: null for none. */
type WaitingAnswer = { leagueId: Id<"leagues">; letter: WaitingLetter | null };

/** The same letter again keeps the state as it was, so the shell doesn't re-render for it. */
const sameWaiting = (last: WaitingAnswer | null, next: WaitingAnswer) =>
  last?.leagueId === next.leagueId && last.letter?.letterId === next.letter?.letterId && last.letter?.subject === next.letter?.subject ? last : next;

/** Mail's Needs you in the league, as Home's Mail panel reads it (`api.mail.mail.latest`): its newest
 *  letter, the one Continue goes to. No answer while it loads; none signed out. */
function NeedsYouWatch({ leagueId, onAnswer }: { leagueId: Id<"leagues">; onAnswer: (answer: WaitingAnswer) => void }) {
  const latest = useQuery(api.mail.mail.latest, { leagueId });
  useEffect(() => {
    if (latest === undefined) return;
    const first = latest?.needsYou[0];
    onAnswer({ leagueId, letter: first === undefined ? null : { letterId: first.letterId, subject: first.subject, link: first.link } });
  }, [latest, leagueId, onAnswer]);
  return null;
}

/** Whether his lineup is due, and his first doubtful or out starter. The second is asked only once
 *  the first says he runs a team there: isDue's null is anyone else, whom league home's reads refuse. */
function LineupDueWatch({ leagueId, onAnswer, onStarter }: { leagueId: Id<"leagues">; onAnswer: (answer: LineupDueAnswer) => void; onStarter: (answer: StarterAnswer) => void }) {
  const times = useQuery(api.lineup.lineupDue.isDue, { leagueId });
  const minute = useMinute();
  const due = times === undefined ? undefined : lineupDueAt(times, minute);
  useEffect(() => {
    if (due !== undefined) onAnswer({ leagueId, due });
  }, [due, leagueId, onAnswer]);
  return times ? <StarterWatch leagueId={leagueId} minute={minute} onAnswer={onStarter} /> : null;
}

/** A league's latest answer to which of his starters is doubtful or out, the first in the pitch's
 *  order, in Continue's words: null for none. */
type StarterAnswer = { leagueId: Id<"leagues">; starter: string | null };

/** The starters Home's and Mail's Needs you list (S16.7), by the same read. No answer while it loads. */
function StarterWatch({ leagueId, minute, onAnswer }: { leagueId: Id<"leagues">; minute: number; onAnswer: (answer: StarterAnswer) => void }) {
  const flagged = liveHome.useFlaggedStarters(leagueId, minute);
  const [first] = flagged ?? [];
  const starter = flagged === undefined ? undefined : first === undefined ? null : starterOnContinueWords(first);
  useEffect(() => {
    if (starter !== undefined) onAnswer({ leagueId, starter });
  }, [starter, leagueId, onAnswer]);
  return null;
}
