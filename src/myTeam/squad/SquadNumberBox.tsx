import { useState } from "react";
import { HIGHEST_NUMBER, LOWEST_NUMBER } from "../../../convex/squads/squadNumberRange";
import { ENTER_KEY } from "../../shared/browserEvents";
import { useChange, type Changing } from "../../shared/useChange";
import type { SquadNumberChanges } from "../seam";
import type { Row } from "./SquadTable";
import { numberLabel, numberRefusedWords } from "./words";

/** The numbers a manager can give, offered in the box's list. */
const NUMBERS = Array.from({ length: HIGHEST_NUMBER - LOWEST_NUMBER + 1 }, (_, index) => LOWEST_NUMBER + index);
const NUMBERS_LIST_ID = "squad-numbers";

type Sent = Pick<Row, "playerId" | "name">;

/** The Squad tab's squad number change, held by the tab rather than his panel: leaving his box for
 *  another man's row sends his number and closes his panel at once, and the refusal must still be
 *  said, naming him (#4169). */
export function useNumbering() {
  const change = useChange();
  const [sent, setSent] = useState<Sent | null>(null);
  const problem = change.problem === null || sent === null ? null : numberRefusedWords(sent.name, change.problem);
  return {
    change,
    /** Sends his number, remembering whose it is. */
    send: (player: Sent, save: () => ReturnType<SquadNumberChanges["set"]>) => {
      setSent(player);
      return save();
    },
    /** What his panel says: the refusal of his own number only. */
    problemOf: (code: number) => (sent?.playerId === code ? problem : null),
    /** What the tab says while the panel open, if any, isn't his. */
    problemBesides: (open: number | null) => (sent?.playerId === open ? null : problem),
  };
}
export type Numbering = ReturnType<typeof useNumbering>;

/** His number, in his season panel (#13): typed, or picked from the box's list of 1 to 99. It is
 *  sent when the box is left or Enter is pressed, and goes back to the one held if refused. An
 *  empty box takes his number away, and his club's comes back. What isn't a number from 1 to 99 is sent as typed, and the
 *  server's refusal says why (squadNumbers.ts). */
export function SquadNumberBox({ player, change, save }: { player: Row; change: Changing; save: (number: number | null) => ReturnType<SquadNumberChanges["set"]> }) {
  const held = player.number === null ? "" : String(player.number);
  const [typed, setTyped] = useState(held);
  // A number changed on another screen shows here at once: the box keeps the last one held and
  // takes the new one while it renders, as rules/NumberBox.tsx does.
  // Null after an emptied box is sent, so the box takes whatever is held then: his club's number
  // where his club gives him one (#13), even one his manager's number matched.
  const [lastHeld, setLastHeld] = useState<string | null>(held);
  if (lastHeld !== held) {
    setLastHeld(held);
    setTyped(held);
  }
  // The box waits while its number is sent.
  const [sending, setSending] = useState(false);
  const send = async () => {
    const trimmed = typed.trim();
    if (trimmed === held) {
      change.clear();
      return;
    }
    const number = trimmed === "" ? null : Number(trimmed);
    setSending(true);
    const made = await change.run(() => save(number));
    setSending(false);
    // Made, the box shows what was sent ("07" as the 7 it was taken as), and an emptied box what
    // his shirt now wears; refused, the one held comes back (it hasn't changed, so the sync above
    // won't bring it).
    if (!made) setTyped(held);
    else if (number === null) setLastHeld(null);
    else setTyped(String(number));
  };
  return (
    <>
      <input
        type="text"
        inputMode="numeric"
        list={NUMBERS_LIST_ID}
        aria-label={numberLabel(player.name)}
        value={typed}
        disabled={sending}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={() => void send()}
        onKeyDown={(event) => {
          if (event.key === ENTER_KEY) event.currentTarget.blur();
        }}
        className="text-box w-squad-number font-bold"
      />
      <datalist id={NUMBERS_LIST_ID}>
        {NUMBERS.map((number) => (
          <option key={number} value={number} />
        ))}
      </datalist>
    </>
  );
}
