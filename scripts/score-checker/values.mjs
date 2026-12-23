// What the score checker scores with, written out again from spec/, never from convex/: the point of a
// second scorer is that it can't share the site's mistakes, so nothing under scripts/score-checker/
// imports the site's code (tests/scripts/score-checker/independent.test.mjs). The shape is the one a
// saved scoring version has, as those are read off the deployment and scored with as they stand.

/** The Premier League's id at the feed: the competition of a league or match that names none. */
export const PREMIER_LEAGUE = 8;

/** The feed's names for the stats the first set scores (spec/14, The first scoring set). */
export const STAT = {
  minutes: "minutes",
  goals: "goals_scored",
  assists: "assists",
  cleanSheets: "clean_sheets",
  conceded: "goals_conceded",
  saves: "saves",
  penaltiesSaved: "penalties_saved",
  penaltiesMissed: "penalties_missed",
  yellows: "yellow_cards",
  reds: "red_cards",
  secondYellows: "second_yellow",
  ownGoals: "own_goals",
  tackles: "total_tackle",
  interceptions: "interception",
  blocks: "outfielder_block",
  recoveries: "ball_recovery",
  clearances: "total_clearance",
};

const FULL_APPEARANCE_MINUTES = 60;

/** One value for each area, back to front (spec/05, The pitch). */
const byArea = (goalkeeper, defence, defensiveMidfield, midfield, attackingMidfield, attack) => ({
  byArea: { goalkeeper, defence, defensiveMidfield, midfield, attackingMidfield, attack },
});
const APPEARANCE = {
  shape: "bands",
  stat: STAT.minutes,
  stack: false,
  values: { all: [{ atLeast: 1, points: 1 }, { atLeast: FULL_APPEARANCE_MINUTES, points: 2 }] },
};
const perAction = (stat, values, options = {}) => ({ shape: "perAction", stat, values, ...options });
const perCount = (stat, values) => ({ shape: "perCount", stat, values });
const SIXTY_FIRST = { minMinutes: { all: FULL_APPEARANCE_MINUTES } };
const NOTHING = { every: 1, points: 0 };

/** The bad days that cost the same in every set (spec/14's first set; spec/22 S22.15). */
const COSTS_AND_PENALTIES = [
  perAction(STAT.yellows, { all: -1 }),
  perAction(STAT.reds, { all: -3 }),
  perAction(STAT.ownGoals, { all: -2 }),
  perAction(STAT.penaltiesMissed, { all: -2 }),
  perAction(STAT.penaltiesSaved, { all: 5 }),
];

const CONCEDED = { every: 2, points: -1 };
const SAVES = { every: 3, points: 1 };

/** The site's first scoring set (spec/14, The first scoring set): FPL's own for 2025/26, no bonus
 *  and no defensive contribution, every midfield area a midfielder's. In force until the admin first
 *  saves one. */
export const FIRST_SET = {
  wholePointsOnly: false,
  rules: [
    APPEARANCE,
    perAction(STAT.goals, byArea(10, 6, 5, 5, 5, 4)),
    perAction(STAT.assists, { all: 3 }),
    perAction(STAT.cleanSheets, byArea(4, 4, 1, 1, 1, 0), SIXTY_FIRST),
    perCount(STAT.conceded, byArea(CONCEDED, CONCEDED, NOTHING, NOTHING, NOTHING, NOTHING)),
    perCount(STAT.saves, byArea(SAVES, NOTHING, NOTHING, NOTHING, NOTHING, NOTHING)),
    ...COSTS_AND_PENALTIES,
  ],
};

/** The area each classic line is priced at: a line has a row of its own (spec/22 S22.19). */
export const AREA_OF_LINE = { GK: "goalkeeper", DEF: "defence", CM: "midfield", AM: "attackingMidfield", FWD: "attack" };
/** Each classic line's fewest and most on the pitch until a league changes them (spec/22 S22.9). */
export const FIRST_LINE_LIMITS = {
  GK: { minimum: 1, maximum: 1 },
  DEF: { minimum: 3, maximum: 5 },
  CM: { minimum: 1, maximum: 5 },
  AM: { minimum: 0, maximum: 4 },
  FWD: { minimum: 1, maximum: 3 },
};

/** A row of spec/22's table, in its own column order. No line is priced in defensive midfield. */
const byLine = (fwd, am, cm, def, gk) => byArea(gk, def, cm, cm, am, fwd);
const DEFCON_MIDFIELD = "league:classic_midfield_stat";
const DEFCON_DEFENDER = "league:classic_defender_stat";
const DEFENDING = [STAT.tackles, STAT.interceptions, STAT.blocks].map((stat) => ({ stat, weight: 1 }));
const every = (count) => ({ every: count, points: 1 });

/** Classic mode's set (spec/22, Scoring, S22.13 to S22.18). */
export const CLASSIC_SET = {
  wholePointsOnly: false,
  ownStats: [
    { stat: DEFCON_MIDFIELD, parts: [...DEFENDING, { stat: STAT.recoveries, weight: 0.25 }] },
    { stat: DEFCON_DEFENDER, parts: [...DEFENDING, { stat: STAT.clearances, weight: 0.25 }] },
  ],
  rules: [
    APPEARANCE,
    perAction(STAT.goals, byLine(4, 5, 5, 5, 5)),
    perAction(STAT.assists, { all: 3 }),
    perAction(STAT.cleanSheets, byLine(0, 0, 2, 4, 4), SIXTY_FIRST),
    perCount(STAT.conceded, byLine(NOTHING, NOTHING, NOTHING, CONCEDED, CONCEDED)),
    perCount(DEFCON_MIDFIELD, byLine(NOTHING, every(5), every(4), NOTHING, NOTHING)),
    perCount(DEFCON_DEFENDER, byLine(NOTHING, NOTHING, NOTHING, every(4), NOTHING)),
    perCount(STAT.saves, byLine(NOTHING, NOTHING, NOTHING, NOTHING, every(2))),
    ...COSTS_AND_PENALTIES,
  ],
};

/** Two at the back's own prices for its keeper and defence (spec/05 S05.19), for a formation the
 *  league holds none for. */
export const TWO_AT_THE_BACK = { cleanSheet: 3, goalConceded: -1 };
