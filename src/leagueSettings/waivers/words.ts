// The Waivers tab's words: the bid order and when bids settle.

import type { WEEKDAYS } from "../../../convex/rules/leagueRulesShape";
import { twelveHourWords } from "../../../convex/shared/moments";
import { hoursWords } from "../../../convex/shared/time";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { BID_ORDER_TITLE } from "../../shared/words";

/** How waivers run (spec/03, spec/08; #1200, the waivers picture's Waivers tab). The tab keeps
 *  "Waivers" as the rule's name; the rest says bids (SPEC.md Glossary, Craig, 18 Nov 2026). */
export const waiversTitle = "Waivers";
export const waiverOrderLabel = BID_ORDER_TITLE;
/** Each order type explained, and when a change applies (Craig, 6 Nov 2026, on #1200; S03.11). */
export const waiverOrderHint =
  "With reverse table order, the bottom of the table bids first. A successful bid sends a team to the back until the gameweek ends, then the order resets. With rolling, a successful bid sends a team to the back, and the order never resets. A change starts at the next deadline, with the order as it stands then.";
export const runsLabel = "Bids settle, UK time";
export const runDayLabel = (run: number) => `Settle ${run}, day`;
export const runTimeLabel = (run: number) => `Settle ${run}, time`;
export const removeRunWords = "Remove";
export const removeRunLabel = (run: number) => `Remove settle time ${run}`;
export const addRunWords = "Add a settle time";
export const runsHint = `Bids settle on every player released for ${hoursWords(WAIVER_MS)} or more. A settle time between a deadline and the gameweek's last match is skipped.`;
/** The Rules' way to the Guide's entry on free agents (S03.19). */
export const freeAgentsGuideWords = "Free agents in the Guide";
export const runTwiceWords = "Two settle times are the same. Change or remove one.";
export const weekdayNames: Record<(typeof WEEKDAYS)[number], string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
/** A run's time of day, 12-hour as every screen says a time: "6pm". */
export const runTimeWords = (hour: number, minute: number) => twelveHourWords(hour, minute);
