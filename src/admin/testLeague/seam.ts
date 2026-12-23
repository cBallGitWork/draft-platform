import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

/** A league test mode seeded, and the leagues with bots in as the panel lists them. */
export type TestLeagueMade = FunctionReturnType<typeof api.admin.testLeague.seed>;
export type BotLeagues = FunctionReturnType<typeof api.admin.testLeague.bots>;

/** What the Test league panel needs from the server (spec/20 S20.27, S20.28; #3087, #3088). */
export type TestLeagueSeam = {
  /** Seeds a test league: resolves with it, or with the words saying why it was refused. */
  seed(): Promise<TestLeagueMade | string>;
  /** The leagues with bots in, each with its bots, and whether there were more leagues than were
   *  looked through, live (a hook): undefined while they load. */
  useBots(): BotLeagues | undefined;
  /** Asks for a token that signs a tab in as the team's bot: resolves with it, or with the words
   *  saying why it was refused. */
  signInAs(teamId: Id<"teams">): Promise<FunctionReturnType<typeof api.admin.testLeague.signInAs> | string>;
};
