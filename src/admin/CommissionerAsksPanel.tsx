import { useChange } from "../shared/useChange";
import { Panel, PanelNote, Problem } from "../ui/Panel";
import type { AdminSeam } from "./seam";
import {
  approveAskLabel,
  approveWords,
  commissionerAsksTitle,
  moreAsksWords,
  refuseAskLabel,
  refuseWords,
} from "./words";

// Managers' asks to be commissioner of a league with none (spec/01 S01.3): he approves one, making
// its manager the commissioner at once, or refuses it. Nothing shows while no one is asking. The dashboard has no approved picture: this
// copies its other panels.

export function CommissionerAsks({ seam }: { seam: AdminSeam }) {
  const waiting = seam.useCommissionerAsks();
  const change = useChange();
  if (waiting === undefined || waiting.asks.length === 0) return null;
  return (
    <Panel title={commissionerAsksTitle}>
      <Problem problem={change.problem} />
      <ul aria-label={commissionerAsksTitle} className="border-t border-panel-rule">
        {waiting.asks.map((ask) => (
          <li key={ask.askId} className="flex items-center justify-between gap-2 border-b border-panel-rule px-3 py-1">
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{ask.email}</span>
              <span className="truncate text-event">{ask.leagueName}</span>
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                disabled={change.busy}
                onClick={() => void change.run(() => seam.approveAsk(ask.askId))}
                className="secondary-action"
                aria-label={approveAskLabel(ask.email, ask.leagueName)}
              >
                {approveWords}
              </button>
              <button
                type="button"
                disabled={change.busy}
                onClick={() => void change.run(() => seam.refuseAsk(ask.askId))}
                className="secondary-action"
                aria-label={refuseAskLabel(ask.email, ask.leagueName)}
              >
                {refuseWords}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {waiting.more && <PanelNote edge="b">{moreAsksWords}</PanelNote>}
    </Panel>
  );
}
