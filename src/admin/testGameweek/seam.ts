import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";

/** The gameweek test mode last played or ended, and how far it has got. */
export type TestGameweek = NonNullable<FunctionReturnType<typeof api.admin.testGameweek.latest>>;
type Started = FunctionReturnType<typeof api.admin.testGameweek.play>;

/** What the Play a gameweek panel needs from the server (spec/20 S20.46 to S20.48, S20.50; #3075, #3084). */
export type TestGameweekSeam = {
  /** The gameweek last played or ended, live (a hook): null before any, undefined while it loads. */
  useLatest(): TestGameweek | null | undefined;
  /** Plays the next gameweek, or carries on one stopped part-way: resolves with which, or with the
   *  words saying why it was refused. */
  play(): Promise<Started | string>;
  /** Ends the gameweek under way: resolves as `play` does. */
  fullTime(): Promise<Started | string>;
};
