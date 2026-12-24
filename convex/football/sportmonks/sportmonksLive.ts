// The old path of ../feed/sportmonksLive.ts's `tick`, which the live chain queues with runAt.
// A tick queued here before the move to football/feed/ still runs (ARCHITECTURE.md rule 8).
// Delete this file once a deploy has drained those jobs.
export { tick } from "../feed/sportmonksLive";
