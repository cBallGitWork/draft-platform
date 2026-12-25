import { useId, useState, type ReactNode, type Ref } from "react";
import { listSeparator } from "../../shared/words";
import { Panel, PanelNote, PANEL_BODY, Problem } from "../../ui/Panel";
import { videoSearchUrl } from "../paths";
import type { DubiousGoal } from "./seam";
import {
  anyHighlightsWords,
  commentaryTitle,
  goalTitle,
  locksLong,
  matchLong,
  minuteWords,
  noAssistWords,
  noCommentaryWords,
  onYouTubeWords,
  opensOutsideGlyph,
  pickWords,
  readingListOf,
  reasonWords,
  rulesPickLabel,
  rulesPickNote,
  scoringClubWords,
  settleWords,
  videoAfterWords,
  videoSearch,
  wentOffNote,
  whereToCheckTitle,
  whoMadeItLabel,
  whoMadeItTitle,
} from "./words";

type Man = DubiousGoal["men"][number];

/** The open goal (S24.19, S24.29): what the commentary says around it, the rules' pick and why, who to
 *  give it to, and where to check. `titleRef` is where the keyboard lands as it opens after another. */
export function GoalPanel({
  goal,
  now,
  titleRef,
  busy,
  problem,
  settle,
  className,
}: {
  goal: DubiousGoal;
  now: number;
  titleRef: Ref<HTMLElement>;
  busy: boolean;
  problem: string | null;
  settle: (assister: DubiousGoal["pick"]["assister"]) => void;
  className: string;
}) {
  return (
    <Panel
      title={
        <span ref={titleRef} tabIndex={-1}>
          {goalTitle(goal)}
        </span>
      }
      aside={<span className="text-right text-soft">{matchLong(goal)}</span>}
      className={className}
    >
      <div className="grid md:grid-cols-dubious-goal">
        <div className="border-panel-rule md:border-r">
          <Subhead>{commentaryTitle}</Subhead>
          <Said goal={goal} />
          <div className={PANEL_BODY}>
            <p>
              <span className="text-soft">{rulesPickLabel}</span> <span className="font-semibold">{pickWords(goal)}</span>
            </p>
            <p className="text-soft">{reasonWords(goal)}</p>
          </div>
        </div>
        <div>
          <Subhead>{whoMadeItTitle(goal)}</Subhead>
          <WhoMadeIt goal={goal} now={now} busy={busy} problem={problem} settle={settle} />
        </div>
      </div>
      <Subhead>{whereToCheckTitle}</Subhead>
      <WhereToCheck goal={goal} />
    </Panel>
  );
}

const Subhead = ({ children }: { children: ReactNode }) => <h3 className="bg-head px-3 py-0.5 font-semibold text-ground">{children}</h3>;

/** Sportmonks' lines around the goal, its own lit. */
function Said({ goal }: { goal: DubiousGoal }) {
  if (goal.said.length === 0) return <PanelNote>{noCommentaryWords}</PanelNote>;
  return (
    <ul>
      {goal.said.map((line, index) => {
        const isThisGoal = line.isGoal && line.minute === goal.minute && line.extraMinute === goal.extraMinute;
        return (
          <li key={index} className={`flex gap-3 border-b border-panel-rule px-3 py-2 ${isThisGoal ? "bg-figure/10" : "text-soft"}`}>
            <span className="w-vidiprinter-minute shrink-0 font-bold text-figure">{minuteWords(line)}</span>
            <span className="min-w-0 wrap-anywhere">{line.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The men it could be, the rules' pick first and chosen, then No assist; and Settle it. */
function WhoMadeIt({ goal, now, busy, problem, settle }: { goal: DubiousGoal; now: number; busy: boolean; problem: string | null; settle: (assister: Man | null) => void }) {
  const name = useId();
  const lockId = useId();
  const { men, pick, closesAt } = goal;
  const ruled = pick.assister?.playerId ?? null;
  /** Undefined until he picks: the rules' pick, which a later read of the match may still change. */
  const [picked, choose] = useState<number | null | undefined>(undefined);
  const chosen = picked !== undefined && (picked === null || men.some(({ playerId }) => playerId === picked)) ? picked : ruled;
  const closed = closesAt !== null && closesAt <= now;
  const rows: (Man | null)[] = [...men.filter(({ playerId }) => playerId === ruled), ...men.filter(({ playerId }) => playerId !== ruled), null];
  return (
    <>
      <div role="radiogroup" aria-label={whoMadeItLabel(goal)}>
        {rows.map((man) => {
          const id = man?.playerId ?? null;
          const notes = [id === ruled ? rulesPickNote : null, man !== null && !man.onPitch ? wentOffNote : null].filter((note) => note !== null);
          return (
            <label key={id} className="flex min-h-tap items-center gap-2 border-b border-panel-rule px-3 lg:min-h-filter">
              <input type="radio" name={name} className="radio-well" checked={id === chosen} onChange={() => choose(id)} />
              <span className="w-5 shrink-0 text-right text-muted">{man?.number}</span>
              <span className={`min-w-0 wrap-anywhere ${id === chosen ? "font-semibold" : ""}`}>{man?.name ?? noAssistWords}</span>
              {notes.length > 0 && <span className="ml-auto text-right text-muted">{notes.join(listSeparator)}</span>}
            </label>
          );
        })}
      </div>
      <div className={PANEL_BODY}>
        {/* Greyed, never disabled: a disabled button drops the keyboard's place. */}
        <button
          type="button"
          aria-disabled={closed || busy}
          aria-describedby={lockId}
          onClick={() => {
            if (!closed && !busy) settle(men.find(({ playerId }) => playerId === chosen) ?? null);
          }}
          className={`${closed ? "action-idle" : "action"} self-start lg:min-h-8 lg:text-data`}
        >
          {settleWords}
        </button>
        <Problem problem={problem} />
        <p id={lockId} className="text-muted">
          {locksLong(closesAt, now)}
        </p>
      </div>
    </>
  );
}

/** Its competition's reading list: the written sources by name, then each channel's highlights as a
 *  YouTube search for the match, which finds them once they are up (S24.29). */
function WhereToCheck({ goal }: { goal: DubiousGoal }) {
  const list = readingListOf(goal.competitionId);
  const written = list?.written(goal.club ?? scoringClubWords) ?? [];
  const videos = list?.videos ?? [{ channel: undefined, videoAfter: null }];
  return (
    <ol className="p-3 leading-6">
      {written.map((source, index) => (
        <Source key={source} place={index + 1}>
          {source}
        </Source>
      ))}
      {videos.map(({ channel, videoAfter }, index) => (
        <Source key={channel ?? ""} place={written.length + index + 1}>
          <a href={videoSearchUrl(videoSearch(goal, channel))} target="_blank" rel="noreferrer" className="inline-flex min-h-tap items-center gap-1 underline lg:min-h-0">
            {channel === undefined ? anyHighlightsWords : onYouTubeWords(channel)}
            <span aria-hidden="true">{opensOutsideGlyph}</span>
          </a>{" "}
          {videoAfter !== null && <span className="text-muted">{videoAfterWords(videoAfter)}</span>}
        </Source>
      ))}
    </ol>
  );
}

function Source({ place, children }: { place: number; children: ReactNode }) {
  return (
    <li className="flex items-baseline gap-2.5">
      <span aria-hidden="true" className="w-3.5 shrink-0 text-muted">
        {place}
      </span>
      <span>{children}</span>
    </li>
  );
}
