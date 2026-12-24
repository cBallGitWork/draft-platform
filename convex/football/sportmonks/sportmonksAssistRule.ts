// Why a blank goal's assist went where it did (spec/24), kept apart from the rules themselves
// (sportmonksAssists.ts) so the schema can list them for each match's stored assists (#2819).

/** Why a blank goal's assist went where it did. */
export const ASSIST_RULE = {
  /** A man's own stats carry an assist no goal event names (Gvardiol, gameweek 4): official. */
  statsAssist: "statsAssist",
  /** The goal line names the last pass (`S24.3`, `S24.7`). */
  lastPass: "lastPass",
  /** A team-mate's shot saved, blocked or off the woodwork, scored on the rebound (`S24.4`). */
  rebound: "rebound",
  /** The scorer's own first chance saved: whoever set it up (`S24.8`). */
  firstChance: "firstChance",
  /** The fouled man of a penalty (`S24.5`). */
  penaltyWon: "penaltyWon",
  /** The man whose shot hit the hand for a penalty (`S24.6`). */
  handball: "handball",
  /** The man VAR names on giving the penalty, where the commentary names none (`S24.31`). */
  varPenalty: "varPenalty",
  /** The fouled man of a free kick scored directly (`S24.25`). */
  freeKickWon: "freeKickWon",
  /** The taker won the penalty himself: no assist (`S24.10`). */
  takerWonIt: "takerWonIt",
  /** A team-mate's cross or shot turned in by an opponent (`S24.11`). */
  ownGoal: "ownGoal",
  /** An opponent's mistake, or the scorer winning the ball himself: obviously no assist (`S24.13`). */
  obviousNone: "obviousNone",
  /** Nothing in the commentary gives one, as a flick-on or a real clearance (`S24.7`, `S24.9`). */
  none: "none",
  /** The admin gave it to another man than the rules did, or to nobody (`S24.16`). */
  setByAdmin: "setByAdmin",
} as const;
export type AssistRule = (typeof ASSIST_RULE)[keyof typeof ASSIST_RULE];

/** The one-line reason a ruled assist shows once settled (`S24.18`), by the rule that gave it. */
export const ASSIST_REASON: Readonly<Record<AssistRule, string>> = {
  [ASSIST_RULE.statsAssist]: "in his stats",
  [ASSIST_RULE.lastPass]: "last pass",
  [ASSIST_RULE.rebound]: "his shot, scored on the rebound",
  [ASSIST_RULE.firstChance]: "set up the first chance",
  [ASSIST_RULE.penaltyWon]: "won the penalty",
  [ASSIST_RULE.handball]: "his shot hit the hand",
  [ASSIST_RULE.varPenalty]: "won the penalty",
  [ASSIST_RULE.freeKickWon]: "won the free kick",
  [ASSIST_RULE.takerWonIt]: "the taker won it himself",
  [ASSIST_RULE.ownGoal]: "his cross or shot turned in",
  [ASSIST_RULE.obviousNone]: "no pass led to it",
  [ASSIST_RULE.none]: "no pass led to it",
  [ASSIST_RULE.setByAdmin]: "after review",
};
