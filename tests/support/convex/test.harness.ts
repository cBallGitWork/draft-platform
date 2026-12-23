/// <reference types="vite/client" />
// Every Convex test's shared setup: a fresh Convex, a faked fetch and a refused read, and a quiet
// console for the failures a test sets out to cause. Each test file's own harness builds its feeds
// on these.

import { convexTest, type TestConvex as TestConvexOf } from "convex-test";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { expect, vi } from "vitest";
import type { TableNames } from "../../../convex/_generated/dataModel";
import type { MutationCtx } from "../../../convex/_generated/server";
import schema from "../../../convex/schema";

/** Every file in convex/, keyed by its path from here, as convex-test needs them: it finds
 *  convex/'s root by the `_generated` files among them. */
export const modules = import.meta.glob("../../../convex/**/*.ts");

export type TestConvex = TestConvexOf<typeof schema>;

/** A registered function as Convex's runtime marks it, all a sweep reads of one. */
export type RegisteredFunction = { isMutation?: boolean; isAction?: boolean; isPublic?: boolean; exportArgs?: () => string };

/** Every public query, mutation and action, keyed "folder/module:name". Read from the deployed
 *  modules, so a function added later is found without anyone listing it. */
export const publicFunctions = () => registeredFunctions((fn) => fn.isPublic === true);

/** Every registered function `wanted` picks, keyed as publicFunctions keys them. */
export async function registeredFunctions(wanted: (fn: RegisteredFunction) => boolean): Promise<Map<string, RegisteredFunction>> {
  const found = new Map<string, RegisteredFunction>();
  for (const [path, load] of Object.entries(modules)) {
    // Convex deploys only files with one dot in their name, and none of _generated.
    const module = path.match(/^(?:\.\.\/)+convex\/((?!_generated\/)[^.]+)\.ts$/)?.[1];
    if (!module) continue;
    for (const [name, exported] of Object.entries((await load()) as Record<string, unknown>)) {
      const fn = exported as RegisteredFunction | undefined;
      if (fn?.exportArgs && wanted(fn)) found.set(`${module}:${name}`, fn);
    }
  }
  return found;
}

/** A test's own Convex, empty, on the real schema and functions; with `atConvexLimits`, a function
 *  that reads or writes past Convex's own per-transaction limits throws, as it would deployed. */
export function freshConvex(atConvexLimits = false): TestConvex {
  return convexTest({ schema, modules, transactionLimits: atConvexLimits });
}

/** How many documents `read` reads, and what it gives: for a test holding a read to what it needs. */
export const documentsReadBy = <Output>(t: Pick<TestConvex, "run">, read: (ctx: MutationCtx) => Promise<Output>) =>
  t.run(async (ctx) => {
    const output = await read(ctx);
    return { output, documents: (await ctx.meta.getTransactionMetrics()).documentsRead.used };
  });

/** Writing hundreds of rows is slow in convex-test, so a test that walks a read up to its cap and
 *  past it gets longer to run. The rules cap's 1,000 rows (#894) take 10s on a laptop and over 30s
 *  on CI's runner, so the margin is wide; it stays under npm test's whole-run deadline. */
export const ROWS_TO_THE_CAP = { timeout: 120_000 };

/** Where a cap-walking test's made-up player and match codes start: codes no recorded player or
 *  match uses, so `MADE_UP_CODES + i` never meets a real one. */
export const MADE_UP_CODES = 900_000;

/** A test that runs a whole sync or a replay through convex-test: a few seconds alone, too near
 *  vitest's 5s default on a busy core, so it gets 30s. */
export const SLOW_TEST = { timeout: 30_000 };

/** One character that is two UTF-16 units, for the typed-text limits, which count characters. */
export const EMOJI = "\u{1F3C6}";

/** The clock runs on to `time` with nothing else happening, firing each scheduled function as it
 *  falls due, and those they schedule that are due by then. */
export async function clockRunsTo(t: TestConvex, time: number): Promise<void> {
  vi.advanceTimersByTime(time - Date.now());
  await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(0));
}

/** The site is down for `ms`: the time moves on and no scheduled function runs, so each one waiting
 *  runs `ms` late, as the clock next moves on to it. */
export const siteDown = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** Lets `ms` pass, and runs every scheduled function that falls due in it. */
export async function elapse(t: TestConvex, ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await t.finishInProgressScheduledFunctions();
}

/** Runs every scheduled function, and those they schedule, however far off, the clock jumping to each. */
export const everyJobRuns = (t: TestConvex) => t.finishAllScheduledFunctions(vi.runAllTimers);

/** The scheduled functions still waiting to run, in the order they were scheduled; only those of
 *  `fn` when it is given. */
export async function pendingJobs(t: TestConvex, fn?: FunctionReference<"mutation" | "action", "internal" | "public">) {
  const name = fn && getFunctionName(fn);
  return (await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).filter(
    (job) => job.state.kind === "pending" && (name === undefined || job.name === name),
  );
}

/** What a faked feed answers a URL it refuses, unless the test names another status. */
export const REFUSED_STATUS = 503;

/** A fetch answering each URL with its body in `bodies`, and each URL `refuses` picks with
 *  `refusedStatus`. Any other URL is the test's mistake: it throws, naming the URL. */
export function fakeFetch(
  bodies: ReadonlyMap<string, unknown>,
  refuses: (url: string) => boolean = () => false,
  refusedStatus = REFUSED_STATUS,
) {
  return vi.fn(async (url: string) => {
    if (refuses(url)) return new Response(null, { status: refusedStatus });
    if (!bodies.has(url)) throw new Error(`no fake for ${url}`);
    return Response.json(bodies.get(url));
  });
}

/** The failure a read records when a faked feed refuses `url`. */
export function refusedError(url: string): string {
  return `${url} answered ${REFUSED_STATUS}`;
}

/** Every row of every table in the schema, by table: for a check that a refused call wrote nothing. */
export const everyRow = (t: TestConvex) =>
  t.run(async (ctx) => {
    const rows: Record<string, unknown[]> = {};
    for (const table of Object.keys(schema.tables) as TableNames[]) rows[table] = await ctx.db.query(table).collect();
    return rows;
  });

/** A refusal the person is shown: a ConvexError carrying the reason. A plain Error reaches the
 *  browser as "Server Error", its message lost, so matching the message alone would pass it.
 *  `label` names the case in a failure, for a check run over several. */
export async function expectRefused(attempt: Promise<unknown>, reason: string, label?: string): Promise<void> {
  const error = await attempt.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  expect(error, label).toBeInstanceOf(ConvexError);
  expect((error as ConvexError<string>).data, label).toBe(reason);
}

// Vitest loads the setup file and this import as one module, so the flag this sets reaches the
// guard. Were they ever two copies, every silenced test would fail loudly, not pass quietly.
export { silenceConsoleError, silenceConsoleWarn } from "../console.setup";
