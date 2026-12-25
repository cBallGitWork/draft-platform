import { previewSays } from "../../shared/preview";
import type { TestGameweekSeam } from "./seam";

// The Play a gameweek panel in the preview: one gameweek part-way through.

export const previewTestGameweek: TestGameweekSeam = {
  useLatest: () => ({ gameweek: 19, how: "recording", state: "playing", recordedSeason: 2025, problem: null, leaguesLeft: [], matchesEnded: 6, matches: 10 }),
  play: previewSays("no gameweek was played"),
  fullTime: previewSays("no match was ended"),
};
