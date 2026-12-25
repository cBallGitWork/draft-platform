// The old path of ./matches/matchScores.ts's `ofGameweek`, which an open tab calls by path. A tab loaded before the move to football/matches/
// still finds it (ARCHITECTURE.md rule 8). Delete this file once every tab has reloaded and the
// queued jobs have run.
export { ofGameweek } from "./matches/matchScores";
