import { andListWords } from "../shared/moments";
import { STARTER_COUNT } from "../lineup/lineup";
import type { TellMoment } from "./letterMoments";
import type { LineupStanding, Words } from "./letterShape";

// What the deadline letter says (spec/16 S16.4, S16.5; approved/mail): split from letterWords.ts,
// as trades' and waivers' are. deadlineLetter.ts files it and reads it again when it is shown.

const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** How the lineup stands, in a line: "Lineup set", "Lineup set, 1 doubt in your eleven", or with
 *  nobody in the eleven, "No lineup set yet", once `locked` "No lineup set". */
function lineupLine({ empty, doubts, out }: LineupStanding, locked: boolean): string {
  if (empty >= STARTER_COUNT) return locked ? "No lineup set" : "No lineup set yet";
  const wrong = [
    ...(empty > 0 ? [counted(empty, "empty slot", "empty slots")] : []),
    ...(doubts > 0 ? [counted(doubts, "doubt", "doubts")] : []),
    ...(out > 0 ? [`${out} out`] : []),
  ];
  return wrong.length === 0 ? "Lineup set" : `Lineup set, ${andListWords(wrong)} in your eleven`;
}

/** The deadline letter for `gameweek`, locking at `at`, told with `tell`: "GW10 locks …" while the
 *  deadline is to come, "GW10 locked …" once it has passed (Craig, 10 Dec 2026, on #2971), and how
 *  the lineup stands, or nothing of the lineup where that can't be read (null). */
export function deadlineLetter(gameweek: number, at: number, locked: boolean, standing: LineupStanding | null, tell: TellMoment): Words {
  return {
    subject: `GW${gameweek} ${locked ? "locked" : "locks"} ${tell(at)}`,
    body: standing === null ? "" : `${lineupLine(standing, locked)}.`,
  };
}
