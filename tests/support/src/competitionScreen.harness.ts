// The Premier League section's tests' opener (tests/src/competition/*.test.tsx): the app at the
// section, for the manager, with the fake seam's data (competition.harness.ts).

import { PREMIER_LEAGUE_PATH } from "../../../src/frame/menu";
import type { CompetitionData } from "./competition.harness";
import { manager, openApp } from "./shell.harness";

export const openSection = (competition: CompetitionData = {}) => openApp(PREMIER_LEAGUE_PATH, manager, { competition });
