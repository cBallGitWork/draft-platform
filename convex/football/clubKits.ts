// The old path of ./clubs/clubKits.ts's `all` and `set`, which an open tab calls by path. A tab loaded before the move to football/clubs/
// still finds it (ARCHITECTURE.md rule 8). Delete this file once every tab has reloaded and the
// queued jobs have run.
export { all, set } from "./clubs/clubKits";
