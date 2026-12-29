// The server's time, as an open tab reads it (S04.24, S05.50): Ann's laptop clock 2 minutes slow,
// her draft clock and deadline countdown still show the time left everyone else sees. The tab asks
// the server for its time as it opens and again after each reconnect (convex/release/serverTime.ts)
// and keeps how far its own clock is from it; every countdown reads `serverNow`. Until the server
// answers, the tab's own clock stands.

import { SECOND_MS } from "../../convex/shared/time";

/** An answer slower than this is asked for again: the server read its clock somewhere in the wait,
 *  so the tab could be out by up to half of it (a slow first connection, #4409). */
export const QUICK_ANSWER_MS = 2 * SECOND_MS;

/** How many times one sync asks before it settles for the quickest of slow answers. */
export const MAX_ASKS = 4;

let offset = 0;
/** How long the answer behind `offset` took to come back; with none taken yet, endless. */
let takenRoundTrip = Infinity;
const listeners = new Set<() => void>();

/** The time now by the server's clock. */
export const serverNow = () => Date.now() + offset;

/** One answer: the server's time, `serverAt`, asked for at `sentAt` and answered at `receivedAt`
 *  by this tab's clock. */
type Answer = { serverAt: number; sentAt: number; receivedAt: number };

const roundTrip = ({ sentAt, receivedAt }: Answer) => receivedAt - sentAt;

/** Takes an answer: the server read its clock about halfway between asking and answering, so the
 *  tab's clock is behind it by the difference. Every countdown watching redraws. */
function setServerTime(answer: Answer) {
  offset = answer.serverAt - (answer.sentAt + answer.receivedAt) / 2;
  takenRoundTrip = roundTrip(answer);
  for (const listener of listeners) listener();
}

/** Hears each time the server's time is taken; returns the way to stop. */
export function onServerTime(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Asks the server for its time, with `ask`, and takes it. An answer slower than
 *  `QUICK_ANSWER_MS` is asked for again, up to `MAX_ASKS` times, keeping the quickest; a quick
 *  answer is always taken, a slow one only when it is quicker than the one the tab goes by. A
 *  failed ask leaves the tab's clock as it was and logs why. */
export async function syncServerTime(ask: () => Promise<number>): Promise<void> {
  let best: Answer | null = null;
  try {
    for (let asks = 0; asks < MAX_ASKS; asks++) {
      const sentAt = Date.now();
      const serverAt = await ask();
      const answer = { serverAt, sentAt, receivedAt: Date.now() };
      if (!best || roundTrip(answer) < roundTrip(best)) best = answer;
      if (roundTrip(answer) <= QUICK_ANSWER_MS) break;
    }
  } catch (error) {
    console.error(SERVER_TIME_FAILED_LOG, error);
  }
  if (best && (roundTrip(best) <= QUICK_ANSWER_MS || roundTrip(best) < takenRoundTrip)) setServerTime(best);
}

/** A connection that counts its connections, as Convex's client does. */
type Connection = {
  connectionState(): { connectionCount: number };
  subscribeToConnectionState(listener: (state: { connectionCount: number }) => void): () => void;
};

/** Calls `then` each time `connection` comes back after its first connection; returns the way to
 *  stop. An answer lost when the connection dropped is sent again and comes back late, so the tab
 *  asks afresh. */
export function onReconnect(connection: Connection, then: () => void): () => void {
  let seen = connection.connectionState().connectionCount;
  return connection.subscribeToConnectionState(({ connectionCount }) => {
    if (connectionCount > Math.max(seen, 1)) then();
    seen = Math.max(seen, connectionCount);
  });
}

/** What the log says, before the error, when the server's time couldn't be read. */
const SERVER_TIME_FAILED_LOG = "Reading the server's time failed; countdowns go by this device's clock";

/** For tests: back to the tab's own clock, as a reload does before the server answers. */
export function forgetServerTime() {
  offset = 0;
  takenRoundTrip = Infinity;
}
