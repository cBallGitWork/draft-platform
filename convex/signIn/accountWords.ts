import { andListWords } from "../shared/moments";

// What a manager is told when his account can't be deleted (spec/25 S25.10), in one place for
// Craig to change.

export const deleteAccountRefusals = {
  /** He still runs `leagues`, by name: as commissioner, co-commissioner or the manager setting it up. */
  stillRunning: (leagues: readonly string[]) =>
    `You still run ${andListWords(leagues)}. Step down from that role first, then you can delete your account.`,
};
