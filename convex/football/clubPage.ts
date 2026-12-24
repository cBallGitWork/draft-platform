// The old path of ./clubs/clubPage.ts's `ofClub`, which an open tab calls by path. A tab loaded before the move to football/clubs/
// still finds it (ARCHITECTURE.md rule 8). Delete this file once every tab has reloaded and the
// queued jobs have run.
export { ofClub } from "./clubs/clubPage";
