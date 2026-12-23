// How scripts/record-match.mjs sums up one saved poll as a line: the match read's newest commentary
// line and how the commentary changed, its state, clock and team stats, home first, and how many men
// the team sheets name and whether they are confirmed.

import { AWAY, HOME, SM_TEAM_STAT } from "../convex/football/sportmonks/sportmonksRaw.ts";
import { errorMessage } from "../convex/shared/errors.ts";
import { SECOND_MS } from "../convex/shared/time.ts";

/** The match a read of one holds, or undefined where it holds none. */
const matchIn = (body) => body?.data?.[0];
const matchOf = (saved, kind) => matchIn(saved.reads.find((read) => read.kind === kind)?.body);

/** The match's `state_id` in a saved poll, or null when that read failed. */
export function matchState(saved) {
  return matchOf(saved, "match")?.state_id ?? null;
}

/** When the match a read holds kicks off, in ms, or undefined where it says no time. */
export function kickoffOf(body) {
  const seconds = matchIn(body)?.starting_at_timestamp;
  return typeof seconds === "number" ? seconds * SECOND_MS : undefined;
}

/** The team stats Sportmonks totals for a side, by the names shown; it totals no red cards. */
const SHOWN_STATS = [
  ["shots", SM_TEAM_STAT.shots],
  ["on target", SM_TEAM_STAT.shotsOnTarget],
  ["possession", SM_TEAM_STAT.possession],
  ["corners", SM_TEAM_STAT.corners],
  ["yellows", SM_TEAM_STAT.yellowCards],
];

/** Where an ISO time's "HH:MM:SS" sits in it: "2026-10-23T19:02:30.000Z". */
const ISO_TIME_OF_DAY = { start: 11, end: 19 };

/** The commentary's lines by id, each as its whole JSON; null for a match with no lines to read. */
function linesById(match) {
  const lines = match?.comments;
  return Array.isArray(lines) ? new Map(lines.map((line) => [line?.id, JSON.stringify(line)])) : null;
}

/** How the commentary moved from one read of a match to the next: "+N -M ~K", lines added, gone and
 *  changed, a line changed when its whole JSON differs. Null when either can't be read as lines. */
export function commentaryChanges(prev, match) {
  const before = linesById(prev);
  const after = linesById(match);
  if (before === null || after === null) return null;
  const count = (from, keep) => [...from.keys()].filter(keep).length;
  const added = count(after, (id) => !before.has(id));
  const gone = count(before, (id) => !after.has(id));
  const changed = count(after, (id) => before.has(id) && before.get(id) !== after.get(id));
  return `+${added} -${gone} ~${changed}`;
}

/** One saved poll as a line: the time, and what each read held or why it failed. Given the last
 *  match read before it, the line also says how the commentary changed since. */
export function summaryLine(saved, prevMatch) {
  const parts = [`${saved.polledAt.slice(ISO_TIME_OF_DAY.start, ISO_TIME_OF_DAY.end)} UTC`];
  for (const read of saved.reads) {
    if (read.error !== undefined) {
      parts.push(`${read.kind} FAILED: ${read.error}${read.cause === undefined ? "" : ` (${read.cause})`}`);
      continue;
    }
    try {
      const match = matchIn(read.body);
      if (match === undefined) throw new Error(read.body?.message ?? "no match sent");
      if (read.kind === "match") parts.push(stateSummary(match), commentarySummary(match, prevMatch), teamStatsSummary(match));
      else parts.push(sheetsSummary(match));
    } catch (error) {
      // A changed shape is what this recording is for: it is saved whole, and said here.
      parts.push(`${read.kind} UNREADABLE: ${errorMessage(error)}`);
    }
  }
  return parts.join("  |  ");
}

function stateSummary({ state_id: state, periods }) {
  const clock = periods?.find((period) => period.ticking === true)?.minutes ?? "-";
  return `state ${typeof state === "number" ? state : `UNREADABLE (${typeof state})`}, clock ${clock}`;
}

function commentarySummary(match, prev) {
  const changes = prev === undefined ? null : commentaryChanges(prev, match);
  const since = changes === null ? "" : `, ${changes}`;
  // The feed's `order` runs with the match; its ids don't.
  const newest = (match.comments ?? []).toSorted((one, other) => (other.order ?? 0) - (one.order ?? 0))[0];
  if (newest === undefined) return `commentary: none${since}`;
  const added = newest.extra_minute === null ? "" : `+${newest.extra_minute}`;
  return `commentary: ${match.comments.length}, newest ${newest.minute ?? "-"}${added}' "${newest.comment}" (${newest.id})${since}`;
}

/** The match a saved poll read, or, when its read failed, the last one before it. */
export const lastMatch = (saved, prev) => matchOf(saved, "match") ?? prev;

const sideOf = (match, location) => match.participants?.find((side) => side.meta?.location === location)?.id;

/** Home then away; a figure Sportmonks doesn't send shows as "?", as it isn't known to be a nought. */
function teamStatsSummary(match) {
  const sent = match.statistics ?? [];
  if (sent.length === 0) return "team stats: none";
  const figure = (location, type) => sent.find((stat) => stat.participant_id === sideOf(match, location) && stat.type_id === type)?.data?.value ?? "?";
  return SHOWN_STATS.map(([label, type]) => `${label} ${figure(HOME, type)}-${figure(AWAY, type)}`).join(", ");
}

function sheetsSummary(match) {
  const named = (location) => (match.lineups ?? []).filter((man) => man.team_id === sideOf(match, location)).length;
  const confirmed = match.metadata?.find((fact) => fact.values?.confirmed !== undefined)?.values.confirmed ?? "not said";
  return `named ${named(HOME)}+${named(AWAY)}, confirmed ${confirmed}`;
}
