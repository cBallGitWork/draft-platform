import type { ReactNode } from "react";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { startingWords, unheldNoticeWords } from "../../shared/words";
import { Notice, Panel, Status } from "../../ui/Panel";
import { PITCH_ROOM_STYLE } from "../../ui/pitch/pitchMarkings";
import type { SquadMember } from "./lineupEdits";
import type { OpenTactics } from "./seam";
import { inOutWords, joinedBenchWords, SELECTION_TITLE } from "./words";

/** Who came into the eleven and who dropped out since the manager last set it (spec/05 `S05.88`),
 *  who joined the squad since, and a player the football sync doesn't hold. */
export function SquadNotices({ tactics, squad }: { tactics: OpenTactics; squad: ReadonlyMap<number, SquadMember> }) {
  const joined = tactics.lineup.joinedBench;
  const changed = inOutWords(tactics.sinceSet);
  return (
    <>
      {changed !== null && <Notice>{changed}</Notice>}
      {joined.length > 0 && <Notice>{joinedBenchWords(joined.map((code) => squad.get(code)!.name))}</Notice>}
      {tactics.squad.some((member) => member.unheld) && <Notice>{unheldNoticeWords}</Notice>}
    </>
  );
}

/** The room under the toolbar in either game mode: the pitch, the Selection table and, as
 *  `children`, the panels down the right. The pitch is the tab's centrepiece (plate.md, Decided): as
 *  tall as the window, so scrolled to, its whole length shows; the table beside it takes the rest,
 *  and the panels the right; on a phone each goes under the one before. */
export function TacticsRoom({
  title,
  saved,
  pitchAside,
  hint,
  pitch,
  starting,
  note,
  leaveIt,
  selection,
  children,
}: {
  /** The pitch's title. */
  title: string;
  /** When the last save landed, on the plate, so a save never moves the pitch. */
  saved: string | null;
  pitchAside?: ReactNode;
  /** What to do next, for screen readers. */
  hint: string;
  pitch: ReactNode;
  /** How many start, said while it is fewer than eleven. */
  starting: number;
  /** What the last move did, who came in and who dropped out first (./useLineupEdits.ts): on the
   *  Selection plate, so the pitch and the table never move under the next tap. */
  note: string | null;
  /** What happens if he does nothing (spec/05 `S05.91`), there until a move has something to say. */
  leaveIt: string | null;
  selection: ReactNode;
  children: ReactNode;
}) {
  return (
    <div style={PITCH_ROOM_STYLE} className="pitch-room flex flex-wrap items-start gap-2">
      <Panel
        title={title}
        aside={
          <span className="flex items-center gap-3">
            <Status words={saved} className="text-soft" />
            {pitchAside}
          </span>
        }
        className="min-w-0 basis-pitch-panel"
      >
        <p role="status" className="sr-only">
          {hint}
        </p>
        <div className="p-2">{pitch}</div>
      </Panel>
      <Panel
        title={SELECTION_TITLE}
        aside={
          <span className="flex min-w-0 items-center justify-end gap-3">
            <Status words={note} className="text-soft" />
            {note === null && leaveIt !== null && <span className="text-soft">{leaveIt}</span>}
            {starting < STARTER_COUNT && <span className="shrink-0 text-event">{startingWords(starting)}</span>}
          </span>
        }
        className="min-w-0 grow basis-squad"
      >
        {selection}
      </Panel>
      <div className="flex min-w-0 grow basis-widgets flex-col gap-2 lg:grow-0">{children}</div>
    </div>
  );
}
