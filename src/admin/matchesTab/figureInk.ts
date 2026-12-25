import type { FigureSource } from "../seam";

const INKS: Record<FigureSource, string> = { yours: "text-overridden", workedOut: "text-derived", sportmonks: "text-figure" };

/** A figure's ink on the Matches tab (docs/design/approved/admin-matches/README.md): the admin's in
 *  lilac, a nought of his too; otherwise nothing or a nought muted, full time's cyan, Sportmonks' yellow. */
export const figureInk = (figure: number | null, source: FigureSource): string =>
  source !== "yours" && (figure === null || figure === 0) ? "text-muted" : INKS[source];
