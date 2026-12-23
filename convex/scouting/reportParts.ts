// A scout's report in its four parts (spec/19, The report; Scouting's approved picture), as the
// brief asks Claude to write it (scoutWords.ts) and the screens show it. Pure, so both share it.

/** The parts' heads, in the order a report gives them. */
export const REPORT_HEADS = ["Fit", "Form", "Job security", "Fixtures"] as const;

type ReportPart = { head: string | null; text: string };

/** A line opening a part: its head, any bold marks Claude put round it dropped, then its words. */
const PART_LINE = new RegExp(`^\\W*(${REPORT_HEADS.join("|")})\\W*:\\W*(.*)$`, "i");

/** The report's parts, each under its head. A report with any of the four missing, as one written
 *  before reports came in parts, is shown whole with no head rather than have a line guessed at. */
export function reportParts(text: string): ReportPart[] {
  const parts: ReportPart[] = [];
  for (const line of text.split("\n").map((each) => each.trim()).filter((each) => each !== "")) {
    const opens = PART_LINE.exec(line);
    const last = parts.at(-1);
    if (opens !== null) parts.push({ head: REPORT_HEADS.find((head) => head.toLowerCase() === opens[1].toLowerCase())!, text: opens[2] });
    else if (last !== undefined) last.text = `${last.text} ${line}`.trim();
    else return [{ head: null, text }];
  }
  const whole = parts.length === REPORT_HEADS.length && REPORT_HEADS.every((head, index) => parts[index].head === head && parts[index].text !== "");
  return whole ? parts : [{ head: null, text }];
}
