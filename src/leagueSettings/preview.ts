// League settings in the preview (src/app/preview.ts): the first rules' settings, a change saved now
// taking effect from gameweek 10, and the preview league's teams in the order they joined.

import type { Id } from "../../convex/_generated/dataModel";
import { FIRST_RULES } from "../../convex/rules/firstRules";
import { HOUR_MS } from "../../convex/shared/time";
import { leagueSettingsOf } from "../../convex/rules/leagueSettingsPart";
import { previewByHand, previewManagerNames, previewRules, previewSays, previewScoringStart, previewSeasonGameweeks, previewTeamNames } from "../shared/preview";
import { previewSeason } from "../gameweeks/preview";
import { PREVIEW_CHANGES_FROM, PREVIEW_REVISION } from "../rules/preview";
import { previewIdOf } from "../shared/previewDraw";
import type { LeagueSettingsSeam } from "./seam";
import { previewClaims, previewWaivers } from "../myTeam/claims/preview";
import {
  unchangedCoCommissionerOutcome,
  unchangedDraftStartOutcome,
  unchangedMaxTeamsOutcome,
  unchangedStartOutcome,
  unmovedOutcome,
  unsavedOutcome,
} from "./words";
import { unchangedHandOnOutcome } from "./handOn/words";
import { unchangedStepDownOutcome } from "./stepDown/words";
import { unchangedNotDraftingOutcome } from "./notDrafting/words";

const view = {
  part: leagueSettingsOf(previewRules),
  revision: PREVIEW_REVISION,
  changesFrom: PREVIEW_CHANGES_FROM,
  seasonGameweeks: previewSeasonGameweeks,
  presetNames: FIRST_RULES.presets.map(({ name }) => name),
  // As the picture draws it: a change applies from its gameweek alone (#4450).
  draftParts: [],
  firstRulesFrom: PREVIEW_CHANGES_FROM,
};
/** The teams have no manager yet, and the commissioner picks for one, as the picture draws it. */
const PREVIEW_PICKED_FOR = 6;
const teamOrder = {
  teams: previewTeamNames.map((name, place) => ({ teamId: previewIdOf(name), name, commissionerPicks: place === PREVIEW_PICKED_FOR })),
  started: false,
  over: false,
};
/** The gameweeks screen's made-up season, begun, scoring from the start the gameweeks screen shows. */
const scoringStart = {
  start: previewScoringStart,
  ticked: previewSeason.filter(({ used }) => used).map(({ gameweek, deadline }) => ({ gameweek, deadline })),
  seasonBegun: true,
  stillToDraft: false,
};

/** The draft waiting for the commissioner, with no date set, its rounds the first rules' squad. */
const draftStart = { startsAt: null, started: false, over: false, rounds: view.part.squadMaximum, teams: teamOrder.teams.length };
/** The preview's squads are empty, so "We're not drafting" doesn't show, as 1440-draft.png draws it;
 *  with `?byhand` they were filled by hand, and the button shows, or with `byhand=done` was pressed. */
const notDrafting = previewByHand === null ? { notDrafting: false, canPress: false } : { notDrafting: previewByHand.notDrafting, canPress: !previewByHand.notDrafting };

/** One trade in review between two other teams, ending tomorrow: the commissioner's to review. */
const tradesInReview = [
  {
    offerId: "preview-review-1" as Id<"tradeOffers">,
    fromTeamName: previewTeamNames[1],
    toTeamName: previewTeamNames[4],
    reviewEndsAt: Date.now() + 20 * HOUR_MS,
    draft: null,
    opens: true,
  },
];

/** The Pro League's managers in the order they joined, the preview manager its commissioner and the
 *  second its co-commissioner. */
const managers = previewTeamNames.map((teamName) => {
  const name = previewManagerNames[teamName];
  return { email: `${name}@example.com`, name, teamId: previewIdOf(teamName), teamName };
});
const runners = { commissioner: managers[0], coCommissioner: managers[1], setUpBy: null, managers };

export const previewLeagueSettings: LeagueSettingsSeam = {
  useSettings: () => view,
  save: previewSays(unsavedOutcome),
  useTeamOrder: () => teamOrder,
  saveTeamOrder: previewSays(unmovedOutcome),
  drawTeamOrder: previewSays(unmovedOutcome),
  markForCommissioner: previewSays(unmovedOutcome),
  useScoringStart: () => scoringStart,
  setScoringStart: previewSays(unchangedStartOutcome),
  useGameweeks: () => previewSeason,
  useDraftStart: () => draftStart,
  setDraftStart: previewSays(unchangedDraftStartOutcome),
  useNotDrafting: () => notDrafting,
  markNotDrafting: previewSays(unchangedNotDraftingOutcome),
  useWaivers: () => previewWaivers,
  usePendingClaims: previewClaims.usePendingClaims,
  useTradesInReview: () => tradesInReview,
  useRunners: () => runners,
  setMaxTeams: previewSays(unchangedMaxTeamsOutcome),
  nameCoCommissioner: previewSays(unchangedCoCommissionerOutcome),
  nameCommissioner: previewSays(unchangedHandOnOutcome),
  handOnSetUp: previewSays(unchangedHandOnOutcome),
  stepDownAsCoCommissioner: previewSays(unchangedStepDownOutcome),
};
