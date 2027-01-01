// The address a smoke test opens a screen at as a preview person (src/app/preview.ts reads the
// `?preview=` name), written once so no spec types the parameter by hand (#1810, #1719).

import { PREVIEW_KEY, type PreviewName } from "../../../src/app/preview";
import { PREVIEW_AWAY_KEY, PREVIEW_CLASSIC_KEY, PREVIEW_LIMITS_KEY, PREVIEW_LOCKED_KEY, PREVIEW_LONG_NAMES_KEY } from "../../../src/shared/preview";

/** `path` opened as the preview `session` ("manager", "commissioner", "admin", "visitor"), kept
 *  beside any query `path` already holds: `/matchup?minute=60` becomes `/matchup?minute=60&preview=manager`.
 *  `atLimits` puts the preview at the league limits (#2136), `classic` makes its league a
 *  classic one (spec/22), `locked` puts its waivers in a gameweek's lock (#4525), `longNames`
 *  gives its back line five men, Damsgaard and Latibeaudiere side by side (#4544), and `away` puts
 *  the manager's team in Away mode (S12.85). */
export const previewUrl = (path: string, session: PreviewName, { atLimits = false, classic = false, locked = false, longNames = false, away = false } = {}) =>
  `${path}${path.includes("?") ? "&" : "?"}${new URLSearchParams({ [PREVIEW_KEY]: session, ...(atLimits && { [PREVIEW_LIMITS_KEY]: "" }), ...(classic && { [PREVIEW_CLASSIC_KEY]: "" }), ...(locked && { [PREVIEW_LOCKED_KEY]: "" }), ...(longNames && { [PREVIEW_LONG_NAMES_KEY]: "" }), ...(away && { [PREVIEW_AWAY_KEY]: "" }) })}`;
