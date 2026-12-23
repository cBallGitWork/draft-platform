import { useEffect, useState } from "react";
import { SECOND_MS } from "../../convex/shared/time";

/** How long a button that has just changed what it does can't be pressed. */
export const JUST_CHANGED_MS = SECOND_MS;

/** Whether `value` changed in the last moment, from the very render it changes in: for a button that
 *  does something else once it does (Draft then Undo, Assign then Move), so a second, impatient press
 *  meant for the first does nothing. The value a screen opens with has not changed. */
export function useJustChanged(value: string | boolean | null): boolean {
  const [settled, settle] = useState(value);
  useEffect(() => {
    if (value === settled) return;
    const timer = setTimeout(() => settle(value), JUST_CHANGED_MS);
    return () => clearTimeout(timer);
  }, [value, settled]);
  return value !== settled;
}
