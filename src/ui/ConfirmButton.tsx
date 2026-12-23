import { useState } from "react";
import { cancelWords } from "../shared/controls/words";
import { Confirm } from "./Confirm";

/** What a button asks before it acts: the question, and the words on yes. */
export type Asked = { question: string; yes: string };

/** A button for a step that can't be taken back, or that reaches every league: pressed, it becomes
 *  its question (Confirm.tsx), and only yes does it. Either answer puts the button back, `disabled`
 *  while the step runs, so what came of it can be said beside it. Asking, it takes a line of its
 *  own in a row that wraps. */
export function ConfirmButton({
  label,
  asked,
  onYes,
  disabled = false,
  plain = false,
  className = "secondary-action self-start",
}: {
  label: string;
  asked: Asked;
  onYes: () => void;
  disabled?: boolean;
  plain?: boolean;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" disabled={disabled} onClick={() => setAsking(true)} className={className}>
        {label}
      </button>
    );
  }
  return (
    <div className="flex basis-full flex-col items-start gap-2">
      <Confirm
        {...asked}
        no={cancelWords}
        busy={disabled}
        plain={plain}
        onYes={() => {
          setAsking(false);
          onYes();
        }}
        onNo={() => setAsking(false)}
      />
    </div>
  );
}
