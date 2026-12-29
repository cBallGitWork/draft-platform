import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { contrast, inkOn, type Ink } from "../football/clubs/clubColours";

// A team's colours (spec/12, Team colours): one, two or three from a set palette of 16, the first
// its header's and the second and third its stripe's (S12.26, S12.32). A new team starts on two
// at random (S12.33); its manager or the admin changes them (../leagues/teamSettings.ts, setColours).

/** The palette, by name (Craig, 19 Nov 2026, on #2684: "16, adding claret, pink, teal, grey"). */
export const TEAM_COLOURS = [
  "red",
  "maroon",
  "claret",
  "orange",
  "yellow",
  "green",
  "darkGreen",
  "teal",
  "skyBlue",
  "royalBlue",
  "navy",
  "purple",
  "pink",
  "grey",
  "black",
  "white",
] as const;

export type TeamColour = (typeof TEAM_COLOURS)[number];

/** One colour of the palette, as the server stores and takes it. */
export const teamColour = v.union(...TEAM_COLOURS.map((colour) => v.literal(colour)));

/** A team's colours, first to third: three slots, the first required and the other two optional
 *  (Craig, 26 Nov 2026, on #2684). The same colour may fill more than one (S12.32: all red is a kit). */
export const teamColours = v.array(teamColour);

/** Two different colours for a new team (S12.33), its first one no other team in the league
 *  starts on while the palette has one free. */
export function startingColours(teams: Doc<"teams">[], random: () => number): Infer<typeof teamColours> {
  const taken = new Set(teams.map((team) => team.colours?.[0]));
  const free = TEAM_COLOURS.filter((colour) => !taken.has(colour));
  const pool = free.length > 0 ? free : [...TEAM_COLOURS];
  const first = pickOne(pool, random);
  return [first, pickOne(TEAM_COLOURS.filter((colour) => colour !== first), random)];
}

/** Each palette colour as drawn, `#rrggbb`. */
export const TEAM_COLOUR_VALUES: Record<TeamColour, string> = {
  red: "#d71920",
  maroon: "#6b0f1a",
  claret: "#8b1e3f",
  orange: "#f36c21",
  yellow: "#fdd116",
  green: "#1e9e4a",
  darkGreen: "#0b5d2e",
  teal: "#00827f",
  skyBlue: "#6cabdd",
  royalBlue: "#1c4fa1",
  navy: "#132257",
  purple: "#5b2d8e",
  pink: "#f49ac1",
  grey: "#8a8d91",
  black: "#1a1a1a",
  white: "#ffffff",
};

/** styles.css's `--color-soft`, a header's small labels, the faintest of its coloured words: soft,
 *  cyan or yellow (teamHeader.test.tsx holds the two equal). */
const LABEL_COLOUR = "#caced4";
/** WCAG 2.1 AA's least contrast for text. */
const TEXT_CONTRAST = 4.5;

/** How a team's page wears its colours (S12.25, S12.32): its header in the first, inked in
 *  whichever ink reads on it, over a stripe of the second and third side by side, or of the first
 *  alone when it holds one. `oneInk` where its labels would be too faint in their own colour, so
 *  every word takes the ink (Craig, 23 Dec 2026, on red and teal: "All white"). Nothing for a team
 *  with none, whose header stays the plate's. */
export type TeamPaint = { header: string; ink: Ink; oneInk: boolean; stripe: string[] };

export function teamPaintOf(colours: readonly TeamColour[] | undefined): TeamPaint | undefined {
  const [first, ...trim] = (colours ?? []).map((colour) => TEAM_COLOUR_VALUES[colour]);
  if (first === undefined) return undefined;
  return { header: first, ink: inkOn(first), oneInk: contrast(first, LABEL_COLOUR) < TEXT_CONTRAST, stripe: trim.length > 0 ? trim : [first] };
}

/** The palette's families: two colours from one are too close to tell apart in a matchup (Craig,
 *  10 Dec 2026, on #2686: red v royal blue isn't). A colour in none is only too close to itself. */
const COLOUR_FAMILIES: readonly (readonly TeamColour[])[] = [
  ["red", "maroon", "claret"],
  ["green", "darkGreen", "teal"],
  ["skyBlue", "royalBlue", "navy"],
  ["black", "grey"],
  ["white", "yellow", "pink"],
];

/** Whether two palette colours are too close to tell apart: the same colour, or one family. */
function tooClose(one: TeamColour, other: TeamColour): boolean {
  return one === other || COLOUR_FAMILIES.some((family) => family.includes(one) && family.includes(other));
}

/** The colour each half of a matchup's header takes (S12.27): the team listed first its first, the
 *  second its first colour that isn't too close to that, as with a kit clash; with none, the plate's
 *  indigo (null), so the halves always differ (Craig, 10 Dec 2026, on #2686). A side with no colours,
 *  the league's average or a team before any are held, stays on the plate (null). */
export function matchupColours(
  first: readonly TeamColour[] | undefined,
  second: readonly TeamColour[] | undefined,
): [TeamColour | null, TeamColour | null] {
  const left = first?.[0];
  if (left === undefined) return [null, second?.[0] ?? null];
  return [left, second?.find((colour) => !tooClose(colour, left)) ?? null];
}

/** A matchup half's colour as drawn, with the ink that reads on it; undefined on the plate. */
export function sidePaintOf(colour: TeamColour | null): { colour: string; ink: Ink } | undefined {
  if (colour === null) return undefined;
  const value = TEAM_COLOUR_VALUES[colour];
  return { colour: value, ink: inkOn(value) };
}

const pickOne =<Item>(items: readonly Item[], random: () => number): Item => items[Math.floor(random() * items.length)];
