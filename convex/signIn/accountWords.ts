import { andListWords } from "../shared/moments";

// What a manager is told when his account can't be deleted (spec/25 S25.10), in one place for
// Craig to change: the Account page before he tries, and the server if he does.

const thenDeleteWords = "then you can delete your account.";

/** The leagues he still runs, by name: `handOn` as commissioner or as the manager running one
 *  until its draft, `stepDown` as co-commissioner. */
type StillRunning = { handOn?: readonly string[]; stepDown?: readonly string[] };

export const deleteAccountRefusals = {
  /** He hands on the leagues he runs, and steps down from those he is co-commissioner of
   *  (docs/design/approved/account/1440-commissioner.png). */
  stillRunning: ({ handOn = [], stepDown = [] }: StillRunning) =>
    [
      handOn.length > 0 && `You run ${andListWords(handOn)}. Hand ${handOn.length === 1 ? "it" : "each one"} on to someone else first`,
      stepDown.length > 0 && `You're co-commissioner of ${andListWords(stepDown)}. Step down${handOn.length > 0 ? " there" : ""} first`,
    ]
      .filter(Boolean)
      .join(". ") + `, ${thenDeleteWords}`,
};

/** Why he can't delete his account, from the leagues he runs and whether he hands each one on
 *  (its commissioner, or running it until its draft) or steps down (its co-commissioner); null
 *  when he runs none. */
export function deleteRefusalOf(running: readonly { name: string; handsOn: boolean }[]): string | null {
  if (running.length === 0) return null;
  return deleteAccountRefusals.stillRunning({
    handOn: running.filter(({ handsOn }) => handsOn).map(({ name }) => name),
    stepDown: running.filter(({ handsOn }) => !handsOn).map(({ name }) => name),
  });
}
