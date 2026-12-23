import { andListWords } from "../shared/moments";

// What a manager is told when his account can't be deleted (spec/25 S25.10), in one place for
// Craig to change: the Account page before he tries, and the server if he does.

const thenDeleteWords = "then you can delete your account.";

export const deleteAccountRefusals = {
  /** He is commissioner of `leagues`, by name (docs/design/approved/account/1440-commissioner.png). */
  commissioner: (leagues: readonly string[]) => `You run ${andListWords(leagues)}. Make someone else commissioner there first, ${thenDeleteWords}`,
  /** He still runs `leagues`, by name, some as co-commissioner or as the manager setting one up. */
  stillRunning: (leagues: readonly string[]) => `You still run ${andListWords(leagues)}. Step down first, ${thenDeleteWords}`,
};

/** Why he can't delete his account, from the leagues he runs and whether he is each one's
 *  commissioner; null when he runs none. */
export function deleteRefusalOf(running: readonly { name: string; commissioner: boolean }[]): string | null {
  if (running.length === 0) return null;
  const names = running.map(({ name }) => name);
  return running.every(({ commissioner }) => commissioner) ? deleteAccountRefusals.commissioner(names) : deleteAccountRefusals.stillRunning(names);
}
