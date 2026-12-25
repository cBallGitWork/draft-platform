// Why a man is out as the feed's sync holds it (`availabilityReason`), put together and taken apart in
// one place. Kept free of the server and of convex/schema/, as the screens import it.

/** Between the feed's name for what keeps him out and the day he is expected back. */
const BACK_ON = " - Expected back ";
/** The feed's reason as it is held, "Hamstring Injury - Expected back 22 Nov", from its two parts. */
export const reasonHeld = (why: string, back: string | null) => (back === null ? why : `${why}${BACK_ON}${back}`);
/** The held reason's two parts, each null where it has none. */
export function reasonAndReturn(reason: string | null): { why: string | null; back: string | null } {
  const [why, back] = reason?.split(BACK_ON) ?? [];
  return { why: why ?? null, back: back ?? null };
}
