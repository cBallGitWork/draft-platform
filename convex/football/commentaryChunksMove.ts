// The old path of ./matches/commentaryChunksMove.ts's `moveToChunks`, which queues its next page with runAfter. A page queued before the move to football/matches/
// still finds it (ARCHITECTURE.md rule 8). Delete this file once every tab has reloaded and the
// queued jobs have run.
export { moveToChunks } from "./matches/commentaryChunksMove";
