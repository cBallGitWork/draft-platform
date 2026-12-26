import { useEffect, useRef, useState } from "react";
import { ESCAPE_KEY, KEY_DOWN } from "../../shared/browserEvents";
import { markedBy } from "./focusMarks";

/** The key that puts a picked-up player back. */
const PUT_BACK_KEY = ESCAPE_KEY;

/** What the manager has in hand on the Tactics tab and what is open over it: the player picked up,
 *  the player whose panel is open, the window under the toolbar, and the control the focus goes to
 *  next. What Escape closes, and in which order, is settled here. `opened` is the player whose
 *  panel is open at first, null for none. */
export function useTacticsHand(opened: number | null) {
  const [pickedPlayerId, setPickedPlayerId] = useState<number | null>(null);
  // The player whose panel is open on top of the right-hand column (plate.md, Tables and panels).
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(opened);
  // The formation window: opened by All formations, or by Save preset… on Your presets, its form
  // open; or a starter's role card, by his id (#848). One at a time, in the same place.
  const [windowOpen, setWindowOpen] = useState<"formations" | "saving" | { roleCard: number } | null>(null);

  // After a move, the moved player keeps the focus, wherever he now stands.
  const root = useRef<HTMLDivElement>(null);
  // Up and Down keep it on the button pressed, or its partner once that one stops at an end.
  const [focusOn, setFocusOn] = useState<readonly string[] | null>(null);
  useEffect(() => {
    if (focusOn === null) return;
    const found = focusOn.map((selector) => root.current?.querySelector<HTMLButtonElement>(selector)).find((each) => each && !each.disabled);
    found?.focus();
    setFocusOn(null);
  }, [focusOn]);

  // Escape puts back the player in hand; with none, it closes the window open, a role card's Role ▾
  // taking the focus, and with none open the selected player's panel, each as its cross does (UI-165).
  useEffect(() => {
    if (pickedPlayerId === null && windowOpen === null && selectedPlayerId === null) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== PUT_BACK_KEY) return;
      if (pickedPlayerId !== null) return setPickedPlayerId(null);
      if (windowOpen === null) return setSelectedPlayerId(null);
      setWindowOpen(null);
      if (typeof windowOpen === "object") setFocusOn([markedBy("role", windowOpen.roleCard)]);
    };
    document.addEventListener(KEY_DOWN, onEscape);
    return () => document.removeEventListener(KEY_DOWN, onEscape);
  }, [pickedPlayerId, windowOpen, selectedPlayerId]);

  const putDown = () => setPickedPlayerId(null);
  /** A player's panel opened, or with null closed, with nobody left in hand. */
  const showPanel = (playerId: number | null) => {
    putDown();
    setSelectedPlayerId(playerId);
  };
  return {
    /** On the element holding every control the focus can go to. */
    root,
    pickedPlayerId,
    selectedPlayerId,
    windowOpen,
    pickUp: (playerId: number) => setPickedPlayerId(playerId),
    putDown,
    /** A tap opens his panel and picks him up at once (spec/05, Moving players; S12.44); a tap on
     *  the player in hand puts him down and closes it. */
    tap: (playerId: number) => {
      if (pickedPlayerId === playerId && selectedPlayerId === playerId) return showPanel(null);
      setPickedPlayerId(playerId);
      setSelectedPlayerId(playerId);
    },
    showPanel,
    openWindow: (which: "formations" | "saving") => setWindowOpen(which),
    openRoleCard: (playerId: number) => {
      putDown();
      setWindowOpen({ roleCard: playerId });
    },
    closeWindow: () => setWindowOpen(null),
    /** The focus to the first of these selectors whose control can take it. */
    focusOn: (selectors: readonly string[]) => setFocusOn(selectors),
  };
}
