import type { ReactNode } from "react";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { startingWords, unheldNoticeWords } from "../../shared/words";
import { Notice, Panel, Problem, Status } from "../../ui/Panel";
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

/** What the tab says of the line-up, at the top of the right-hand column on the desk and between the
 *  pitch and the table on a phone, so the pitch and the table open with the football (Craig, 1 Jan
 *  2027: "Yes, build the fewer rows and merge it"): why the last move was refused, what stops the
 *  eleven standing, then what the last move did or, until one has something to say, what happens if he
 *  does nothing (spec/05 `S05.91`), when it last saved, and `children`, the squad's notices. */
function TacticsNotes({ problem, standing, note, leaveIt, starting, saved, children }: LineupNotes & { children: ReactNode }) {
  const short = starting < STARTER_COUNT;
  const quiet = problem === null && standing === null && note === null && leaveIt === null && saved === null && !short;
  return (
    <div className={NOTES_PLACE}>
      <div className={quiet ? "sr-only" : "flex flex-col gap-1 bg-panel px-3 py-2"}>
        <Problem problem={problem} />
        <Status words={standing} className="alert-strip font-semibold" />
        <Status words={note} className="text-soft" />
        {note === null && leaveIt !== null && <p className="text-soft">{leaveIt}</p>}
        {short && <p className="text-event">{startingWords(starting)}</p>}
        <Status words={saved} className="text-muted" />
      </div>
      {children}
    </div>
  );
}

/** What the notes hold, each null while there is nothing to say. */
export type LineupNotes = {
  /** Why the last move or save was refused, and what stops the eleven on the pitch standing; null in
   *  classic mode, whose strip says both. */
  problem: string | null;
  standing: string | null;
  /** What the last move did, who came in and who dropped out first (./useLineupEdits.ts). */
  note: string | null;
  leaveIt: string | null;
  /** How many start, said while it is fewer than eleven. */
  starting: number;
  /** When the last save landed. */
  saved: string | null;
};

/** The right-hand column sits beside the table from 86rem, the width that holds all three with the
 *  table's Role column whole; on a narrower desk its parts stack with the table beside the pitch, the
 *  notes over it and the panels under it, so nothing lies over the role menus (S05.45). On a phone the
 *  notes come between the pitch and the table. With nothing to say they take no room on the desk; a
 *  phone keeps a line, so the table never jumps. */
const ROOM = "pitch-room flex flex-wrap items-start gap-2 lg:max-[86rem]:beside-pitch lg:max-[86rem]:gap-y-0";
const PITCH_PLACE = "lg:max-[86rem]:row-span-3";
const COLUMN = "contents min-w-0 grow basis-widgets flex-col gap-2 min-[86rem]:flex min-[86rem]:grow-0";
const NOTES_PLACE = "order-1 flex w-full min-w-0 flex-col gap-2 max-lg:min-h-14 lg:max-[86rem]:col-start-2 lg:max-[86rem]:row-start-1 lg:max-[86rem]:mb-2 lg:not-has-[>:not(.sr-only)]:contents";
const TABLE_PLACE = "max-lg:order-2 lg:max-[86rem]:col-start-2 lg:max-[86rem]:row-start-2";
const PANELS_PLACE = "order-3 flex w-full min-w-0 flex-col gap-2 lg:max-[86rem]:col-start-2 lg:max-[86rem]:row-start-3 lg:max-[86rem]:mt-2";

/** The room in either game mode: the pitch, under its `controls` where it has some, the Selection
 *  table and, down the right, the notes, then the panels, its `children`. The pitch is the tab's
 *  centrepiece (plate.md, Decided): as tall as the window, so scrolled to, its whole length shows;
 *  the table beside it takes the rest, and the column the right. */
export function TacticsRoom({
  title,
  controls,
  hint,
  pitch,
  notes,
  notices,
  selection,
  children,
}: {
  /** The pitch's title, for screen readers. */
  title: string;
  controls?: ReactNode;
  /** What to do next, for screen readers. */
  hint: string;
  pitch: ReactNode;
  notes: LineupNotes;
  /** The squad's notices (SquadNotices). */
  notices: ReactNode;
  selection: ReactNode;
  children: ReactNode;
}) {
  return (
    <div style={PITCH_ROOM_STYLE} className={ROOM}>
      <Panel title={title} titleShown={false} aside={controls} className={`min-w-0 basis-pitch-panel ${PITCH_PLACE}`}>
        <p role="status" className="sr-only">
          {hint}
        </p>
        <div className="p-2">{pitch}</div>
      </Panel>
      <Panel title={SELECTION_TITLE} titleShown={false} className={`min-w-0 grow basis-squad ${TABLE_PLACE}`}>
        {selection}
      </Panel>
      <div className={COLUMN}>
        <TacticsNotes {...notes}>{notices}</TacticsNotes>
        <div className={PANELS_PLACE}>{children}</div>
      </div>
    </div>
  );
}
