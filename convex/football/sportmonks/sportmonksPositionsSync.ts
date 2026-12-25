// The old path of ../feed/sportmonksPositionsSync.ts's `run`, which the daily run and each batch
// queue with runAfter. A run queued here before the move to football/feed/ still runs
// (ARCHITECTURE.md rule 8). Delete this file once a deploy has drained those jobs.
export { run } from "../feed/sportmonksPositionsSync";
