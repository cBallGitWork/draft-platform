import type { ReactNode } from "react";
import { Notice, Problem } from "../../ui/Panel";

/** The Test tab's buttons that start a line, all one width on the desk so their notes line up
 *  (docs/design/approved/admin/1440-test.png). */
export const STEP_BUTTON = "secondary-action justify-center lg:w-42";

/** One job on a line, its button (`children`) and a short note beside it, and under them why it was
 *  refused or what it did (`said`). */
export function Step({ note, problem, said = null, children }: { note: string; problem: string | null; said?: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-panel-rule px-3 py-2">
      <div className="flex flex-wrap items-center gap-3">
        {children}
        <span className="min-w-0 flex-1 basis-40 text-muted">{note}</span>
      </div>
      <Problem problem={problem} />
      {said !== null && <Notice>{said}</Notice>}
    </div>
  );
}
