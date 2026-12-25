import { reportParts } from "../../convex/scouting/reportParts";

/** A scout's report as it is read (spec/19, The report; the approved Scouting picture): Fit, Form,
 *  Job security and Fixtures, each under its own head, or an older report whole. */
export function ReportParts({ text }: { text: string }) {
  return reportParts(text).map((part) => (
    <div key={part.head} className="border-t border-panel-rule px-3 py-1.5 first:border-t-0">
      {part.head !== null && <h3 className="text-soft">{part.head}</h3>}
      <p>{part.text}</p>
    </div>
  ));
}
