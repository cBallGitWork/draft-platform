import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { SECOND_MS } from "../../convex/shared/time";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { useMinute } from "../shared/useMinute";
import { tableTabLink } from "../table/paths";
import { Loading, PAGE_STACK, PageSection } from "../ui/Panel";
import { isSlowDraft, pickMakers, picksOf, pickInRoundOf, roundOf } from "./board";
import { AutoPickNotice, MissedPickNotice, missedPickOf, onAutoPickOf } from "./AutoPickPanel";
import { ClockLeft, pausedAtOf, type OnTheClock } from "./ClockLeft";
import { CommissionerPanel } from "./CommissionerPanel";
import { DESK_ACTION } from "./deskAction";
import { DraftBoard } from "./DraftBoard";
import { usePinnedHead } from "./pinnedHead";
import { PickRoom } from "./PickRoom";
import type { DraftBoard as Board, DraftSeam, DraftState } from "./seam";
import {
  afterBreakWords,
  aPickWords,
  clockHead,
  DRAFT_TITLE,
  draftOrderHead,
  emailsOffWords,
  inAboutWords,
  inPicksWords,
  inWords,
  loadingWords,
  nextHead,
  noDraftWords,
  noStartWords,
  onTheClockHead,
  pickHead,
  pickOfWords,
  readDraftReportLink,
  roundPickWords,
  setByCommissionerWords,
  startsHead,
  stateWords,
  stillNeedForElevenWords,
  stillNeedHead,
  stillNeedWords,
  youPickHead,
  youPickWords,
  yourNextHead,
  youTagWords,
  wholeBoardWords,
} from "./words";

// The draft room (spec/04, The draft room; #1098), built to the approved pictures
// (docs/design/approved/draft-room/): its title bar, the draft's state and where it stands, the
// whole board's button and the scoring notice (Craig, 1 Jan 2027: "Yes, build the fewer rows and
// merge it"), and the board; under it the players list and beside it the right-hand column: the selected player's panel,
// where the reader picks, then his queue, do-not-draft list and auto-pick (PickRoom.tsx; #1099,
// #1100), and for whoever runs the league, the commissioner's panel at its foot
// (CommissionerPanel.tsx; #1101).

type Live = Extract<DraftState, { status: "live" }>;
type Waiting = Extract<DraftState, { status: "waiting" }>;

/** The title and the draft's state sit centred beside the taller facts, as the pictures draw them.
 *  Once it's over, the way to the draft report sits there in their place (S04.84). */
const TITLE_CENTRED = "[&_h1]:self-center";

export function DraftPage({ league, seam }: { league: LeagueSummary; seam: DraftSeam }) {
  // The minute is for the waiting countdown and the emails-off notice's end only: the room's reads take none, so the page doesn't
  // blank to Loading as it turns (#1531).
  const now = useMinute();
  const pinnedHead = usePinnedHead();
  const draft = seam.useDraft(league.leagueId);
  const board = seam.useBoard(league.leagueId);
  // The missed pick whose notice the reader closed (S04.79).
  const [closedMiss, closeMiss] = useState<number | null>(null);
  const [whole, setWhole] = useState(false);
  useToReportAtEnd(draft?.status);
  // An old link to the room of a league that said "We're not drafting" (S04.68).
  const noDraft = draft?.status === "waiting" && draft.notDrafting === true;
  if (draft === undefined || board === undefined || noDraft) {
    return (
      <PageSection title={DRAFT_TITLE}>
        {noDraft ? <p className="bg-panel px-3 py-2 text-muted">{noDraftWords}</p> : <Loading>{loadingWords}</Loading>}
      </PageSection>
    );
  }
  const onTheClock: OnTheClock | null = draft.status === "live" ? { pick: draft.onTheClock.pick, clock: draft.clock } : null;
  const paused = pausedAtOf(draft) !== undefined;
  const state = paused ? stateWords.paused : stateWords[draft.status];
  // After the site was down, the pick on the clock is back on its full clock (S04.22; #2204).
  const afterBreak = draft.status === "live" && draft.clock.afterBreak === true;
  const title = (
    <>
      {DRAFT_TITLE} <span className={`ml-2 align-middle font-sans text-lead font-semibold ${draft.status === "waiting" ? "text-soft" : ""}`}>{state}</span>
      {afterBreak && <span className="ml-2 align-middle font-sans text-lead font-semibold text-soft">{afterBreakWords}</span>}
    </>
  );
  const facts =
    draft.status === "live" && onTheClock !== null ? (
      <LiveFacts draft={draft} board={board} onTheClock={onTheClock} paused={paused} />
    ) : draft.status === "waiting" ? (
      <WaitingFacts draft={draft} board={board} now={now} />
    ) : draft.status === "over" ? (
      // An old link to a finished draft's room stays, with the way to its report (S04.84).
      <Link {...tableTabLink("draft")} className="flex min-h-tap items-center self-center font-semibold">
        {readDraftReportLink}
      </Link>
    ) : undefined;
  // On auto-pick, the notice under the title bar, pinned with it (S04.29); not once it is over.
  const yoursNow = draft.status === "live" && draft.onTheClock.teamId === board.yourTeamId;
  const onAutoPick = draft.status === "over" ? null : onAutoPickOf(board, draft.order.length, yoursNow);
  // While "you're up next" emails are off for the day, its notice under that one (S11.3): gone at midnight UTC, or as the draft ends.
  const emailsBackAt = draft.status === "live" && draft.emailsBackAt !== undefined && now < draft.emailsBackAt ? draft.emailsBackAt : null;
  // After a missed pick, its notice there too till his next turn or he closes it (S04.79).
  const missed = draft.status === "live" ? missedPickOf(board, yoursNow, onAutoPick) : null;
  const missedShown = missed !== null && missed.pick !== closedMiss ? missed : null;
  const notice =
    onAutoPick === null && missedShown === null && emailsBackAt === null ? null : (
      <>
        {onAutoPick !== null && <AutoPickNotice leagueId={league.leagueId} on={onAutoPick} seam={seam} />}
        {missedShown !== null && <MissedPickNotice missed={missedShown} board={board} close={() => closeMiss(missedShown.pick)} />}
        {emailsBackAt !== null && <EmailsOffNotice backAt={emailsBackAt} />}
      </>
    );
  return (
    <PageSection
      title={title}
      beside={
        <>
          {facts}
          {draft.rounds !== null && (
            <button type="button" aria-pressed={whole} onClick={() => setWhole(!whole)} className={`${DESK_ACTION} shrink-0 self-center whitespace-nowrap max-lg:mr-3 max-lg:mb-1 lg:mx-3 lg:my-1 lg:min-h-bar-control`}>
              {wholeBoardWords}
            </button>
          )}
        </>
      }
      shortNotice
      className={facts === undefined ? PAGE_STACK : `${PAGE_STACK} ${TITLE_CENTRED}`}
      pinned={{ className: "pinned-head", ref: pinnedHead, under: notice }}
    >
      <DraftBoard draft={draft} picks={board.picks} tradedPicks={board.tradedPicks} yourTeamId={board.yourTeamId} onTheClock={onTheClock} whole={whole} />
      <PickRoom leagueId={league.leagueId} seam={seam} draft={draft} board={board} onTheClock={onTheClock}>
        {(selected, unselect) =>
          league.powers.runs &&
          draft.status !== "over" && <CommissionerPanel leagueId={league.leagueId} seam={seam} draft={draft} paused={paused} board={board} selected={selected} unselect={unselect} />
        }
      </PickRoom>
    </PageSection>
  );
}

/** Takes whoever is in the room to the draft report on the Table page's Draft tab as the last
 *  pick's 10 seconds run out, the draft going from ending to over (S04.84); a room opened on a
 *  finished draft stays. */
function useToReportAtEnd(status: DraftState["status"] | undefined) {
  const navigate = useNavigate();
  const was = useRef(status);
  useEffect(() => {
    if (was.current === "ending" && status === "over") void navigate(tableTabLink("draft"));
    if (status !== undefined) was.current = status;
  }, [status, navigate]);
}

/** Under the title bar while "you're up next" emails are off till `backAt`, as the auto-pick notice is drawn (S11.3). */
function EmailsOffNotice({ backAt }: { backAt: number }) {
  const { lead, rest } = emailsOffWords(backAt);
  return (
    <p role="status" className="alert-strip">
      <span className="font-bold">{lead}</span> <span className="text-fact">{rest}</span>
    </p>
  );
}

/** One reading of the header: its head over it, ruled off from the one before. One that `shortens`
 *  holds team names (TeamName), which give way from 1440 so every other stays whole (S04.88). */
function Fact({ head, underlined = false, shortens = false, children }: { head: string; underlined?: boolean; shortens?: boolean; children: ReactNode }) {
  return (
    <div className={`border-l border-plate-rule px-3 py-1 lg:flex lg:flex-col lg:justify-center ${underlined ? "shadow-event-under" : ""} ${shortens ? "min-w-0" : WIDE_WHOLE}`}>
      <dt className="text-soft">{head}</dt>
      <dd className={`text-lead font-bold ${shortens ? "flex whitespace-pre" : ""}`}>{children}</dd>
    </div>
  );
}

/** A team's name in the header, cut short where the bar is tight, whole on hover (S04.88). */
function TeamName({ name }: { name: string }) {
  return (
    <span title={name} className="min-w-0 truncate">
      {name}
    </span>
  );
}

/** The header's readings, which fill the title plate's height. From 1440 they keep to one line, the team names cut short when it is tight (S04.88);
 *  narrower, they wrap. */
const WIDE_ONE_LINE = "min-[90rem]:ml-4 min-[90rem]:flex-1 min-[90rem]:flex-nowrap min-[90rem]:justify-end";
const WIDE_WHOLE = "min-[90rem]:shrink-0 min-[90rem]:whitespace-nowrap";
function Facts({ children }: { children: ReactNode }) {
  return <dl className={`flex min-w-0 flex-wrap items-stretch ${WIDE_ONE_LINE}`}>{children}</dl>;
}

/** The team names of the order, by id. */
const namesOf = (order: DraftState["order"]) => new Map<Id<"teams">, string>(order.map(({ teamId, name }) => [teamId, name]));

/** While it runs: the pick on the clock, whose turn it is and the clock (muted while paused,
 *  S04.42), the team next, the reader's next pick, and what his squad still needs (S04.48). */
function LiveFacts({ draft, board, onTheClock, paused }: { draft: Live; board: Board; onTheClock: OnTheClock; paused: boolean }) {
  const { order, rounds } = draft;
  const teams = order.length;
  const { pick, teamId, name } = draft.onTheClock;
  const names = namesOf(order);
  const teamIds = order.map((team) => team.teamId);
  const yours = teamId === board.yourTeamId;
  const next = pickMakers(teamIds, rounds, board.tradedPicks)[pick];
  const yourNext = board.yourTeamId === null ? undefined : picksOf(board.yourTeamId, teamIds, rounds, board.tradedPicks).find((each) => each > pick);
  // A slow draft counts the wait in days or hours, at the full pick time for each pick to come.
  const { pickSeconds } = board;
  const inWordsTo = (picks: number) => (isSlowDraft(pickSeconds) ? inAboutWords(picks * pickSeconds * SECOND_MS) : inPicksWords(picks));
  return (
    <Facts>
      <Fact head={pickHead}>{pickOfWords(pick, teams * rounds)}</Fact>
      <Fact head={onTheClockHead} underlined={yours} shortens>
        <span className="flex min-w-0 items-center">
          <span className="flex min-w-0 display-face">
            <TeamName name={name} />
            {yours && <span className="shrink-0">{youTagWords}</span>}
          </span>{" "}
          <span className={`ml-3 shrink-0 text-title ${paused ? "text-muted" : "text-derived"}`}>
            <ClockLeft onTheClock={onTheClock} />
          </span>
        </span>
      </Fact>
      {next !== undefined && (
        <Fact head={nextHead} shortens>
          <TeamName name={names.get(next)!} />
        </Fact>
      )}
      {yourNext !== undefined && (
        <Fact head={yourNextHead(yours)}>
          {roundPickWords(roundOf(yourNext, teams), pickInRoundOf(yourNext, teams))} <span className="text-derived">{inWordsTo(yourNext - pick)}</span>
        </Fact>
      )}
      {/* The areas short of their minimum (S04.48), then, once none is, what he lacks for eleven (S04.76). */}
      {board.stillNeed.length > 0 ? (
        <Fact head={stillNeedHead}>{stillNeedWords(board.stillNeed)}</Fact>
      ) : (
        board.stillNeedForEleven.length > 0 && <Fact head={stillNeedHead}>{stillNeedForElevenWords(board.stillNeedForEleven)}</Fact>
      )}
    </Facts>
  );
}

/** How many rounds' picks "You pick" names before the start: "8th, then 13th". */
const ROUNDS_SHOWN_BEFORE_START = 2;

/** Before the start: who set the order, where the reader picks, the clock, and
 *  when it starts, counted down a minute at a time. */
function WaitingFacts({ draft, board, now }: { draft: Waiting; board: Board; now: number }) {
  const teamIds = draft.order.map((team) => team.teamId);
  const rounds = Math.min(draft.rounds ?? ROUNDS_SHOWN_BEFORE_START, ROUNDS_SHOWN_BEFORE_START);
  const [first, second] = board.yourTeamId === null ? [] : picksOf(board.yourTeamId, teamIds, rounds, board.tradedPicks);
  return (
    <Facts>
      <Fact head={draftOrderHead}>{setByCommissionerWords}</Fact>
      {first !== undefined && <Fact head={youPickHead}>{youPickWords(first, second ?? null)}</Fact>}
      <Fact head={clockHead}>{aPickWords(board.pickSeconds)}</Fact>
      <Fact head={startsHead(draft.startsAt)}>
        {draft.startsAt === null ? noStartWords : <span className="text-title text-derived">{inWords(draft.startsAt - now)}</span>}
      </Fact>
    </Facts>
  );
}
