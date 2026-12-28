import { useCallback, useEffect, useRef, useState } from "react";
import { ESCAPE_KEY, KEY_DOWN } from "../../shared/browserEvents";
import { markedBy } from "./focusMarks";

/** The key that puts a picked-up player back. */
const PUT_BACK_KEY = ESCAPE_KEY;

/** The focus to the button a role belongs to: his Role ▾, or his block on the pitch. */
export const focusRole = (role: HTMLElement) => role.closest("button")?.focus({ preventScroll: true });

/** What the manager has in hand on the Tactics tab and what is open over it: the player picked up,
 *  the player whose panel is open, the window under the toolbar, and the control the focus goes to
 *  next. What Escape closes, and in which order, is settled here. `opened` is the player whose
 *  panel is open at first, null for none. */
export function useTacticsHand(opened: number | null) {
  const [pickedCode, setPickedCode] = useState<number | null>(null);
  // The player whose panel is open on top of the right-hand column (plate.md, Tables and panels).
  const [selectedCode, setSelectedCode] = useState<number | null>(opened);
  // The formation window: opened by All formations, or by Save preset… on Your presets, its form
  // open; or a starter's role card, by his code (#848). One at a time, in the same place.
  const [windowOpen, setWindowOpen] = useState<"formations" | "saving" | { roleCard: number } | null>(null);
  // How many times the formation window has been opened, so each press opens it afresh: a second
  // Save preset… while it is open shows the name box again (#4170).
  const [windowOpenings, setWindowOpenings] = useState(0);

  // The starter whose role menu is open, and the role it dropped from, on the pitch or in his row.
  const [roleMenu, setRoleMenu] = useState<{ playerCode: number; anchor: HTMLElement } | null>(null);
  const closeRoleMenu = useCallback(() => setRoleMenu(null), []);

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

  // Escape closes a role menu first, the focus back on its role; else it puts back the player in
  // hand; with none, it closes the window open, a role card's Role ▾
  // taking the focus, and with none open the selected player's panel, each as its cross does (UI-165).
  useEffect(() => {
    if (roleMenu === null && pickedCode === null && windowOpen === null && selectedCode === null) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== PUT_BACK_KEY) return;
      if (roleMenu !== null) {
        setRoleMenu(null);
        return focusRole(roleMenu.anchor);
      }
      if (pickedCode !== null) return setPickedCode(null);
      if (windowOpen === null) return setSelectedCode(null);
      setWindowOpen(null);
      if (typeof windowOpen === "object") setFocusOn([markedBy("role", windowOpen.roleCard)]);
    };
    document.addEventListener(KEY_DOWN, onEscape);
    return () => document.removeEventListener(KEY_DOWN, onEscape);
  }, [roleMenu, pickedCode, windowOpen, selectedCode]);

  const putDown = () => setPickedCode(null);
  /** A player's panel opened, or with null closed, with nobody left in hand. */
  const showPanel = (playerCode: number | null) => {
    putDown();
    setSelectedCode(playerCode);
  };
  return {
    /** On the element holding every control the focus can go to. */
    root,
    pickedCode,
    selectedCode,
    windowOpen,
    /** Changes on each opening of the formation window: its key, so each press rebuilds it. */
    windowOpenings,
    roleMenu,
    pickUp: (playerCode: number) => setPickedCode(playerCode),
    putDown,
    /** A tap opens his panel and picks him up at once (spec/05, Moving players; S12.44); a tap on
     *  the player in hand puts him down and closes it. */
    tap: (playerCode: number) => {
      if (pickedCode === playerCode && selectedCode === playerCode) return showPanel(null);
      setPickedCode(playerCode);
      setSelectedCode(playerCode);
    },
    showPanel,
    openWindow: (which: "formations" | "saving") => {
      setWindowOpen(which);
      setWindowOpenings((openings) => openings + 1);
    },
    /** A press on a starter's role: its menu under it, or closed by a second press. */
    toggleRoleMenu: (playerCode: number, anchor: HTMLElement) => {
      putDown();
      setRoleMenu(roleMenu?.anchor === anchor ? null : { playerCode, anchor });
    },
    closeRoleMenu,
    openRoleCard: (playerCode: number) => {
      putDown();
      setRoleMenu(null);
      setWindowOpen({ roleCard: playerCode });
    },
    closeWindow: () => setWindowOpen(null),
    /** The focus to the first of these selectors whose control can take it. */
    focusOn: (selectors: readonly string[]) => setFocusOn(selectors),
  };
}
