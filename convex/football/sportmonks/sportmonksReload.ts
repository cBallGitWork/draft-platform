// The old path of ../feed/sportmonksReload.ts's `season`, which a season's load queues with
// runAfter for its next batch. A batch queued here before the move to football/feed/ still runs
// (ARCHITECTURE.md rule 8). Delete this file once a deploy has drained those jobs.
export { season } from "../feed/sportmonksReload";
