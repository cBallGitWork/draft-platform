// The old path of ./matches/afterFootballSync.ts's `playersLeftIn`, which a sync queues with runAfter for each league. A job queued before the move to football/matches/
// still finds it (ARCHITECTURE.md rule 8). Delete this file once every tab has reloaded and the
// queued jobs have run.
export { playersLeftIn } from "./matches/afterFootballSync";
