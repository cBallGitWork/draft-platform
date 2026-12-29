// A fake of convex/react for a seam's live-wiring tests, routed by function name, so a test sees
// which server function a seam reads or calls and not only what it sent. A function the test
// didn't give throws, naming it, so a mis-wired seam fails rather than passing on a shared fake. A
// query throws as it is read; a mutation or action only when it is called, since a seam takes hold
// of every change it could make, and a test needn't list the ones it never makes.
//
// Use it from vi.mock's factory, with the fakes made by vi.hoisted:
//   vi.mock("convex/react", async () =>
//     (await import("../../support/src/convexReact.harness")).fakeConvexReact({ mutations: { "squads/squads:move": move } }));
//
// `refusesInItsOwnWords` and `failsPlainly` check what a seam's change comes to when the server
// turns it down or can't be reached (src/shared/refusal.ts), so a seam's tests needn't write that out.
// Each fake fails once only and counts its calls, so a change sent twice is caught.

import { getFunctionName, type FunctionReference, type FunctionType } from "convex/server";
import { ConvexError } from "convex/values";
import { expect, type Mock } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { silenceConsoleError } from "../console.setup";

/** The made-up league every live-wiring test reads and writes in. */
export const A_LEAGUE_ID = "league-1" as Id<"leagues">;

/** A query's fake for a read asked at the minute: it answers `answer` at the first minute it is
 *  asked at and is loading (`undefined`) at any later one, as when the clock moves on and the next
 *  answer isn't in yet. */
export function answeredAtFirstMinute<T>(answer: T) {
  let first: number | undefined;
  return (args: "skip" | { now: number }) => {
    if (args === "skip") return undefined;
    first ??= args.now;
    return args.now === first ? answer : undefined;
  };
}

type Fakes = Record<string, (...args: never[]) => unknown>;

export interface ConvexReactFakes {
  /** Each is called with the query's args (or "skip"), and its return is what useQuery gives. */
  queries?: Fakes;
  /** Each is what useMutation gives for that name. */
  mutations?: Fakes;
  /** Each is what useAction gives for that name. */
  actions?: Fakes;
}

export function fakeConvexReact({ queries = {}, mutations = {}, actions = {} }: ConvexReactFakes) {
  const notGiven = (kind: FunctionType, name: string) => new Error(`The convex/react fake was given no ${kind} named ${name}.`);
  const pick = (kind: FunctionType, fakes: Fakes) => {
    // One stand-in per function, as Convex's hooks give the same one on every render.
    const standIns = new Map<string, () => never>();
    return (fn: FunctionReference<FunctionType>) => {
      const name = getFunctionName(fn);
      const fake = fakes[name];
      if (fake) return fake as (...args: unknown[]) => unknown;
      if (kind === "query") throw notGiven(kind, name);
      if (!standIns.has(name)) {
        standIns.set(name, () => {
          throw notGiven(kind, name);
        });
      }
      return standIns.get(name)!;
    };
  };
  const query = pick("query", queries);
  /** A client whose one-off read is answered by the query's fake, connected once and staying so;
   *  one for every render, as Convex's is. */
  const client = {
    query: async (fn: FunctionReference<"query">, args: unknown) => query(fn)(args),
    connectionState: () => ({ connectionCount: 1 }),
    subscribeToConnectionState: () => () => {},
  };
  return {
    useQuery: (fn: FunctionReference<"query">, ...args: unknown[]) => query(fn)(...args),
    /** Each query asked for answered by its fake, under the same key. */
    useQueries: (asked: Record<string, { query: FunctionReference<"query">; args: unknown }>) =>
      Object.fromEntries(Object.entries(asked).map(([key, { query: fn, args }]) => [key, query(fn)(args)])),
    useConvex: () => client,
    useMutation: pick("mutation", mutations),
    useAction: pick("action", actions),
  };
}

interface TurnedDown {
  /** The fake of the server function `change` calls. */
  fake: Mock;
  /** The seam's change, as the screen makes it. */
  change: () => Promise<unknown>;
  /** What the change must resolve with. */
  words: string;
}

/** Checks `change` sends itself once, fails with `failure` and resolves with `words`. */
async function turnedDown({ fake, change, words }: TurnedDown, failure: Error) {
  const sentBefore = fake.mock.calls.length;
  fake.mockRejectedValueOnce(failure);
  expect(await change()).toBe(words);
  expect(fake).toHaveBeenCalledTimes(sentBefore + 1);
}

/** Checks a change the server refuses with `words` resolves with those words. */
export const refusesInItsOwnWords = (change: TurnedDown) => turnedDown(change, new ConvexError(change.words));

/** Checks a change that fails for any other reason resolves with the screen's own `words`, and logs
 *  the failure as what `doing` failed. */
export async function failsPlainly({ doing, ...change }: TurnedDown & { doing: string }) {
  const failure = new Error("offline");
  const logged = silenceConsoleError();

  await turnedDown(change, failure);
  expect(logged).toHaveBeenCalledWith(`${doing} failed:`, failure);
}
