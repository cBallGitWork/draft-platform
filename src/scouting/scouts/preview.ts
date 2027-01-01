// The scouts in the preview (src/app/preview.ts), over Scouting's preview players (../preview.ts):
// a report on Wood, a free agent, two on Palmer, and a scout out on Salah. Sending one saves nothing
// and says so. Stars show for the manager's own men and for Wood.

import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { previewGameMode, previewSays, proLeague } from "../../shared/preview";
import { playableRatings, ratedRoles } from "../../../convex/stars/stars";
import type { PreviewPlayer } from "../preview";
import type { MyScouts, ScoutsSeam, ScoutTrip } from "./seam";

const PALMER = 4;
const SALAH = 6;
const WOOD = 67;
const now = Date.now();
/** How long before the preview opened its scout was sent to Wood, back with his report a day later. */
const WOOD_SENT_AGO = 4 * DAY_MS;
/** When the preview's report on Wood was written, the preview opened at `opened`, as a letter's link names it. */
export const previewWoodReportAt = (opened: number) => opened - WOOD_SENT_AGO + DAY_MS;
const reportOn = (playerCode: number, sentAt: number, text: string): ScoutTrip => ({
  playerCode,
  sentAt,
  dueAt: sentAt + DAY_MS,
  state: "reported",
  report: { text, writtenAt: sentAt + DAY_MS },
});

const TRIPS: readonly ScoutTrip[] = [
  { playerCode: SALAH, sentAt: now - 6 * HOUR_MS, dueAt: now + 18 * HOUR_MS, state: "out", report: null },
  reportOn(
    WOOD,
    now - WOOD_SENT_AGO,
    [
      previewGameMode.classic
        ? "Fit: He lives in the box, and your attacking midfielders would feed him."
        : "Fit: A natural Poacher for your 4-2-3-1. He lives in the box and your crossers would feed him.",
      "Form: Two goals in his last three after a quiet September, and his shots on target are up.",
      "Job security: Starts every week for Forest. No one behind him has started this season.",
      "Fixtures: Palace away, then Coventry at home and Chelsea away. Two kind ones in three.",
    ].join("\n"),
  ),
  reportOn(
    PALMER,
    now - 6 * DAY_MS,
    [
      previewGameMode.classic
        ? "Fit: He creates big chances, and they score well for an attacking midfielder."
        : "Fit: Strong as a Number 10 in a 4-2-3-1. He creates big chances there and they score well for him.",
      "Form: Rising, with returns in four of his last five.",
      "Job security: Starts every match he is fit for.",
      "Fixtures: They soften after the next two.",
    ].join("\n"),
  ),
  reportOn(PALMER, now - 27 * DAY_MS, "Plays off the right more than through the middle so far. Steady minutes, few returns. Worth another look in a month."),
];

const MINE: MyScouts = {
  scouts: 3,
  out: TRIPS.filter((trip) => trip.state === "out").map(({ playerCode, sentAt, dueAt }) => ({ playerCode, name: "Salah", sentAt, dueAt })),
  reports: TRIPS.flatMap(({ playerCode, sentAt, report }) => (report === null ? [] : [{ playerCode, name: playerCode === WOOD ? "Wood" : "Palmer", sentAt, ...report }])),
  left: [],
};

const send = previewSays("no scout was sent");

/** Made-up stars, half a star to five from his code and the role's place, for every role he plays. */
const starsOf = ({ code, ownPositions }: PreviewPlayer) =>
  playableRatings(
    ownPositions,
    ratedRoles(ownPositions).map(({ area, role }, index) => ({ area, role, stars: 0.5 + ((code * 7 + index * 3) % 10) / 2 })),
  );

/** A scouts seam over `players`. */
export function previewScoutsOf(players: readonly PreviewPlayer[]): ScoutsSeam {
  const scouted = new Set(TRIPS.filter((trip) => trip.report !== null).map(({ playerCode }) => playerCode));
  const stars = new Map(players.filter(({ code, ownerTeamName }) => ownerTeamName === proLeague.teamName || scouted.has(code)).map((player) => [player.code, starsOf(player)]));
  return {
    useMyScouts: () => MINE,
    useScoutsOn: (_leagueId, playerCode) => TRIPS.filter((trip) => trip.playerCode === playerCode),
    useStarsOf: (_leagueId, playerCode) => stars.get(playerCode) ?? null,
    useSendScout: () => send,
  };
}
