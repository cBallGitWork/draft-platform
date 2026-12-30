import { expect, test } from "vitest";
import { HELD_STATS } from "../../../convex/football/feed/sportmonksPlayerStats";
import { DOUBLED_STATS, STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { OFFERED_STATS } from "../../../src/shared/offeredStats";

// The names and short codes Craig approved (25 Dec 2026, #265; spec/14 `S14.43`), in the order he
// saw them: one changes only when he says so.

const APPROVED: readonly (readonly [stat: string, name: string, shortCode: string])[] = [
  ["goals_scored", "Goals", "G"],
  ["expected_goals", "Expected goals", "xG"],
  ["winning_goal", "Winning goals", "WinG"],
  ["total_scoring_att", "Shots", "Sh"],
  ["ontarget_scoring_att", "Shots on target", "SoT"], // one-home-ok: the approved name, held here
  ["shot_off_target", "Shots off target", "SOff"],
  ["blocked_scoring_att", "Shots blocked by a defender", "ShB"], // one-home-ok: the approved name, held here
  ["hit_woodwork", "Hit the woodwork", "Wdw"], // one-home-ok: the approved name, held here
  ["big_chance_missed", "Big chances missed", "BCM"], // one-home-ok: the approved name, held here
  ["total_offside", "Offsides", "Off"],
  ["att_pen_goal", "Penalties scored", "PenG"],
  ["penalties_missed", "Penalties missed", "PenM"],
  ["penalty_won", "Penalties won", "PenW"],
  ["assists", "Assists", "A"],
  ["total_att_assist", "Key passes", "KP"], // one-home-ok: the approved name, held here
  ["big_chance_created", "Big chances created", "BCC"], // one-home-ok: the approved name, held here
  ["total_cross", "Crosses", "Crs"],
  ["accurate_cross", "Accurate crosses", "ACrs"],
  ["total_through_ball", "Through balls", "ThB"],
  ["accurate_through_ball", "Accurate through balls", "AThB"],
  ["total_pass", "Passes", "Pas"],
  ["accurate_pass", "Accurate passes", "APas"],
  ["total_long_balls", "Long balls", "LB"],
  ["accurate_long_balls", "Accurate long balls", "ALB"],
  ["total_final_third_passes", "Passes in the final third", "PF3"],
  ["backward_pass", "Backward passes", "BPas"],
  ["total_contest", "Dribbles tried", "DrT"],
  ["won_contest", "Dribbles completed", "Drb"],
  ["touches", "Touches", "Tch"],
  ["was_fouled", "Fouls won", "FW"],
  ["dispossessed", "Dispossessed", "Dis"],
  ["turnover", "Turnovers", "TOv"],
  ["poss_lost_all", "Possession lost", "PosL"],
  ["clean_sheets", "Clean sheets", "CS"], // one-home-ok: the approved name, held here
  ["clean_sheet_half_time", "Clean sheet at half-time", "CSHT"],
  ["goals_conceded", "Goals conceded", "GC"], // one-home-ok: the approved name, held here
  ["goals_conceded_half_time", "Goals conceded by half-time", "GCHT"],
  ["total_tackle", "Tackles", "Tck"],
  ["won_tackle", "Tackles won", "Tkl"], // one-home-ok: the approved name, held here
  ["last_man_tackle", "Last-man tackles", "LMT"],
  ["interception", "Interceptions", "Int"],
  ["outfielder_block", "Blocks", "Blk"],
  ["total_clearance", "Clearances", "Clr"],
  ["clearance_off_line", "Clearances off the line", "CoL"],
  ["ball_recovery", "Ball recoveries", "Rec"],
  ["duel_won", "Duels won", "DuW"],
  ["duel_lost", "Duels lost", "DuL"],
  ["aerial_won", "Headers won", "HdW"],
  ["aerial_lost", "Headers lost", "HdL"],
  ["challenge_lost", "Dribbled past", "DrP"],
  ["offside_provoked", "Caught a man offside", "OffW"],
  ["error_lead_to_shot", "Errors leading to a shot", "ErS"],
  ["error_lead_to_goal", "Errors leading to a goal", "ErG"],
  ["own_goals", "Own goals", "OG"],
  ["penalty_conceded", "Penalties given away", "PenC"],
  ["saves", "Saves", "Sv"],
  ["saved_ibox", "Saves from inside the box", "SvB"],
  ["penalties_saved", "Penalties saved", "PenS"],
  ["good_high_claim", "High claims", "HCl"],
  ["punches", "Punches", "Pun"],
  ["fouls", "Fouls", "Fls"],
  ["yellow_cards", "Yellow cards", "YC"], // one-home-ok: the approved name, held here
  ["second_yellow", "Second yellows", "2YC"],
  ["red_cards", "Red cards", "RC"], // one-home-ok: the approved name, held here
  ["appearances", "Appearances", "Apps"],
  ["game_started", "Starts", "St"],
  ["minutes", "Minutes", "Min"],
  ["total_sub_on", "Came on", "On"], // one-home-ok: the approved name, held here
  ["total_sub_off", "Taken off", "Sub"],
  ["wins", "Wins", "W"],
  ["draws", "Draws", "D"],
  ["losses", "Losses", "L"],
];

test("S14.43: every stat offered has the name and short code Craig approved", () => {
  expect(OFFERED_STATS.map(({ stat, name, shortCode }) => [stat, name, shortCode])).toEqual(APPROVED);
});

test("S14.43: no two of them read alike, case and spaces aside", () => {
  const read = OFFERED_STATS.flatMap(({ name, shortCode }) => [`name ${name}`, `code ${shortCode}`]).map((words) => words.replace(/\s/g, "").toLowerCase());
  expect(read.filter((words, index) => read.indexOf(words) !== index)).toEqual([]);
});

test("a stat a record holds twice is offered once, and its old key keeps the same name", () => {
  const nameOf = (stat: string) => STAT_CATALOGUE.find((each) => each.stat === stat)?.name;
  expect([...DOUBLED_STATS].filter((stat) => !HELD_STATS.has(stat))).toEqual([]);
  expect([nameOf("tackles"), nameOf("recoveries")]).toEqual([nameOf("total_tackle"), nameOf("ball_recovery")]);
});
