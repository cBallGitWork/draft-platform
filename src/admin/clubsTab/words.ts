import type { Pattern } from "../../../convex/football/clubs/clubColours";

// The Clubs tab's words (spec/15, #838; docs/design/approved/admin/1440-clubs.png).

export { saveWords } from "../words";
export const clubsTitle = "Clubs";
export const clubColumns = {
  club: { short: "Club", long: "Club" },
  primary: { short: "Shirt", long: "Shirt" },
  secondary: { short: "Trim", long: "Trim" },
  pattern: { short: "Pattern", long: "Pattern" },
  points: { short: "Pts", long: "League points" },
  setBy: { short: "Set by", long: "Who set the points" },
} as const;
export const primaryLabel = clubColumns.primary.short;
export const secondaryLabel = clubColumns.secondary.short;
export const patternLabel = clubColumns.pattern.short;
export const patternWords: Record<Pattern, string> = { plain: "Plain", stripes: "Stripes" };
/** A club with no colours held: white until he sets them. */
export const uncolouredWords = "No colours";
export const whiteUntilSetWords = "White until set";
export const pickColourWords = "Pick a colour";
/** A colour's box for its code, beside its picker, which is named by the colour alone. */
export const hexLabel = (label: string) => `${label}, colour code`;
// League points (spec/18 S18.12, #3991; docs/design/approved/admin/1440-clubs-points.png).
export const leaguePointsTitle = clubColumns.points.long;
/** A club's total he set, beside it in the list. */
export const setByYouWords = (sportmonks: number) => `Set by you, Sportmonks has ${sportmonks}`;
export const sportmonksHasLabel = "Sportmonks has";
export const setToLabel = "Set to";
/** Under a total he set: it doesn't move with results. */
export const staysWords = (points: number) => `Stays at ${points} until you change it, whatever they win or lose.`;
/** Clears his total, back to Sportmonks' own. */
export const goBackWords = (sportmonks: number) => `Go back to ${sportmonks}`;

/** A club's row button, its name first as it shows it (WCAG 2.5.3; S12.14). */
export const pickClubLabel = (club: string) => `${club}: open its colours`;
