// Who gets the goal, who gets the assist, when it locks, clean sheets and goals let in for a man
// who came off, and the real league table. Written from the spec alone: SPEC.md, spec/05, 07, 10,
// 14, 15, 18, 20, 22, 24, and the approved pictures' notes (docs/design/approved: admin,
// admin-dubious-goals, admin-matches, premier-league), which SPEC.md and spec/24 S24.20 bind.
// Nothing here was read from the project's code or tests.
//
// A case the spec doesn't settle throws Error("silent: ...").
//
// Players are plain ids. `null` for an assister means "no assist".
//
// Not written, because it is withdrawn or over: S24.27, S24.28 (FPL's assists), S24.26 (FPL's
// assists until the site reads Sportmonks; S20.39 made Sportmonks the one feed), S18.1 (tie-breaks
// worked out by us), S18.3, S07.1, S07.5.

export type PlayerId = string;

function silent(theCase: string): never {
  throw new Error("silent: " + theCase);
}

// =============================================================================================
// 1. The assist rules (spec/24, The rules). One set, the same in every league and competition
//    (S24.1), the Premier League's goals included (S24.30).
// =============================================================================================

/**
 * What led to an open-play goal or an own goal, oldest first, newest last.
 * "teammate" is a team-mate of the side the goal COUNTS FOR (so for an own goal, the attackers).
 * A penalty or free kick saved and turned in by a team-mate is open play here: the taker's shot, S24.4.
 * "opponent" is the side that let it in. "scorer" is only used when the goal isn't an own goal.
 */
export type Touch =
  | { by: "teammate"; player: PlayerId; act: "pass" | "cross" }
  /** A shot or a header at goal. "other" is any shot not saved, blocked or off the woodwork. */
  | { by: "teammate"; player: PlayerId; act: "shot"; outcome: "saved" | "blocked" | "woodwork" | "other" }
  /** It came off him; he neither passed nor shot. */
  | { by: "teammate"; player: PlayerId; act: "accidental" }
  /** The scorer's own earlier shot or header, whose rebound he then scored. */
  | {
      by: "scorer";
      act: "shot";
      outcome: "saved" | "blocked" | "woodwork";
      from: "openPlay" | "hisPenalty" | "hisDirectFreeKick";
    }
  /** The scorer won the ball himself (a tackle, an interception). */
  | { by: "scorer"; act: "wonBall" }
  /**
   * smallDeflection / clearance: S24.7. touchOfUnknownSize: the commentary can't tell which.
   * flickOn: a long ball flicked on to the scorer, S24.9. mistake: a bad pass or a slip, S24.13.
   */
  | { by: "opponent"; act: "smallDeflection" | "touchOfUnknownSize" | "clearance" | "flickOn" | "mistake" };

export type GoalKind =
  | { type: "openPlay"; buildUp: Touch[] }
  | { type: "ownGoal"; buildUp: Touch[] }
  | {
      type: "penalty";
      /**
       * Who the commentary names: the man fouled, or the man whose shot (or something else) hit the
       * hand. null when it names neither.
       */
      commentaryNames: { how: "fouled" | "hisShotHitTheHand" | "hisOtherBallHitTheHand"; player: PlayerId } | null;
      /** The man the VAR check that gave the penalty names, and whether he is on the side given it. */
      varNames: { player: PlayerId; onSideGivenIt: boolean } | null;
    }
  | {
      type: "directFreeKick";
      /** The man the commentary says was fouled for it; null when it names nobody. */
      fouled: PlayerId | null;
      /** Given for something other than a foul on a man (a handball, say). */
      nobodyWasFouled?: boolean;
    };

export type Goal = {
  /** For a penalty or a direct free kick he is also the taker. For an own goal, the man who put it in. */
  scorer: PlayerId;
  /** Sportmonks' own assister, or null where it names none. */
  officialAssister: PlayerId | null;
  kind: GoalKind;
};

export type Pick = {
  /** null: no assist. */
  assister: PlayerId | null;
  /** The spec ID that decided it. */
  rule: string;
  /** An "obvious no assist" the commentary shows (S24.13): an opponent's mistake, or he won it himself. */
  obviousNoAssist: boolean;
};

const pick = (assister: PlayerId | null, rule: string, obviousNoAssist = false): Pick => ({
  assister,
  rule,
  obviousNoAssist,
});

/** S24.3, S24.4, S24.7, S24.8, S24.9: read back from the goal to the touch that made it. */
function openPlayPick(buildUp: Touch[]): Pick {
  let hisOwnRebound = false;
  for (let i = buildUp.length - 1; i >= 0; i--) {
    const t = buildUp[i];
    if (t.by === "opponent") {
      // S24.7: a small deflection doesn't break the pass, so look past it. When the commentary can't
      // tell a small touch from a clearance the passer stays the pick (approved picture
      // admin/1440-dubious-goals.png: Baleba's corner off a Fulham defender), and it goes on the panel.
      if (t.act === "smallDeflection" || t.act === "touchOfUnknownSize") continue;
      if (t.act === "clearance") return pick(null, "S24.7");
      if (t.act === "flickOn") return pick(null, "S24.9");
      return pick(null, "S24.13", true); // a bad pass, a slip
    }
    if (t.by === "scorer") {
      if (t.act === "wonBall") return pick(null, "S24.13", true);
      // S24.8: his own shot or header saved or blocked, then his rebound: whoever set up that FIRST
      // chance gets it. So carry on back from the shot.
      if (t.outcome === "woodwork") {
        silent("the scorer's own shot comes back off the woodwork and he scores the rebound (S24.8 says saved or blocked only)");
      }
      if (t.from === "hisPenalty") {
        silent("the scorer's own penalty is saved and he scores the rebound: does the man fouled for it count as setting up the first chance?");
      }
      if (t.from === "hisDirectFreeKick") {
        silent("the scorer's own direct free kick is saved or blocked and he scores the rebound: does the man fouled for it count as setting up the first chance?");
      }
      hisOwnRebound = true;
      continue;
    }
    // A team-mate.
    if (t.act === "pass" || t.act === "cross") return pick(t.player, hisOwnRebound ? "S24.8" : "S24.3");
    if (t.act === "shot") {
      // The last such shot before the goal in a scramble (SPEC.md row 24, #4060).
      if (t.outcome !== "other") return pick(t.player, hisOwnRebound ? "S24.8" : "S24.4");
      silent("a team-mate's shot that wasn't saved, blocked or off the woodwork reaches the scorer, who turns it in");
    }
    silent("the ball came to the scorer off a team-mate who neither passed nor shot");
  }
  // The commentary shows nobody: no pick, and the panel settles it (S24.14).
  return pick(null, "S24.14");
}

/** S24.11: a team-mate's cross or shot turned in as an own goal: that player gets it. */
function ownGoalPick(buildUp: Touch[]): Pick {
  for (let i = buildUp.length - 1; i >= 0; i--) {
    const t = buildUp[i];
    if (t.by === "opponent") {
      if (t.act === "smallDeflection" || t.act === "touchOfUnknownSize") continue; // S24.7
      if (t.act === "clearance") return pick(null, "S24.7");
      if (t.act === "mistake") return pick(null, "S24.13", true); // his own bad back-pass, say
      silent("an own goal after an opponent flicked on a long ball (S24.9 speaks of a ball to the scorer)");
    }
    if (t.by === "scorer") throw new Error("an own goal's build-up has no 'scorer' touch: he is an opponent");
    if (t.act === "cross" || t.act === "shot") return pick(t.player, "S24.11"); // whatever became of the shot
    if (t.act === "pass") silent("a team-mate's pass, neither a cross nor a shot, turned in as an own goal");
    silent("an own goal off a team-mate's accidental touch");
  }
  return pick(null, "S24.14");
}

/** S24.5, S24.6, S24.10, S24.31. The scorer is the taker. */
function penaltyPick(taker: PlayerId, kind: Extract<GoalKind, { type: "penalty" }>): Pick {
  const named = kind.commentaryNames;
  if (named) {
    if (named.player === taker) return pick(null, "S24.10"); // he won it himself
    if (named.how === "fouled") return pick(named.player, "S24.5");
    if (named.how === "hisShotHitTheHand") return pick(named.player, "S24.6");
    silent("a handball penalty where it was a cross or a pass, not a shot, that hit the hand");
  }
  // S24.31: the commentary names neither, but VAR names a man of the side given it.
  const byVar = kind.varNames;
  if (byVar && byVar.onSideGivenIt) {
    return byVar.player === taker ? pick(null, "S24.31") : pick(byVar.player, "S24.31");
  }
  return pick(null, "S24.14");
}

/** S24.25: a free kick scored directly: the player fouled for it gets it. */
function directFreeKickPick(taker: PlayerId, kind: Extract<GoalKind, { type: "directFreeKick" }>): Pick {
  if (kind.nobodyWasFouled) silent("a free kick scored directly that nobody was fouled for (a handball)");
  if (kind.fouled === null) return pick(null, "S24.14");
  if (kind.fouled === taker) {
    silent("a free kick scored directly by the man who was fouled for it (S24.10 speaks of penalties only)");
  }
  return pick(kind.fouled, "S24.25");
}

/** What the site's own rules say about a goal Sportmonks names no assister for (S24.2, S24.30). */
export function rulesPick(goal: Goal): Pick {
  switch (goal.kind.type) {
    case "openPlay":
      return openPlayPick(goal.kind.buildUp);
    case "ownGoal":
      return ownGoalPick(goal.kind.buildUp);
    case "penalty":
      return penaltyPick(goal.scorer, goal.kind);
    case "directFreeKick":
      return directFreeKickPick(goal.scorer, goal.kind);
  }
}

// =============================================================================================
// 2. Dubious goals (spec/24)
// =============================================================================================

/** S24.12 to S24.14, S24.31: does the goal go on the dubious goals panel? */
export function isDubious(goal: Goal): boolean {
  if (goal.officialAssister !== null) return false; // S24.2, S24.12
  const kind = goal.kind;
  if (kind.type === "penalty") {
    // S24.13: skips when the commentary names the fouled man or the man whose shot hit the hand, or
    // the taker won it himself.
    if (kind.commentaryNames) {
      rulesPick(goal); // throws for the ball S24.6 doesn't cover
      return false;
    }
    if (kind.varNames && kind.varNames.onSideGivenIt && kind.varNames.player === goal.scorer) {
      silent("whether a penalty goes on the panel when only VAR names a man and he took it himself (S24.13 skips it, S24.31 keeps it)");
    }
    return true; // S24.31, S24.14
  }
  if (kind.type === "directFreeKick") {
    rulesPick(goal); // throws for the cases S24.25 doesn't cover
    return kind.fouled === null; // S24.13
  }
  return !rulesPick(goal).obviousNoAssist; // S24.13, else S24.14: rebounds and own goals included
}

export type AssistState = {
  /** The admin's answer on the panel, once for every league (S24.16); undefined until he gives one. */
  adminSettled?: { assister: PlayerId | null };
  /** The match has locked (section 3). */
  locked: boolean;
};

export type Assist = {
  /** Who gets the assist's points now (S24.15: the rules' pick counts at once). */
  assister: PlayerId | null;
  /** S24.18: managers see "Assist under review" until it is settled. */
  underReview: boolean;
  from: "official" | "rules" | "admin";
  /** The spec ID behind it. S24.18 wants a one-line reason; its wording isn't the spec's. */
  rule: string;
};

/** Who gets the assist, as things stand. */
export function assist(goal: Goal, state: AssistState): Assist {
  if (goal.officialAssister !== null) {
    // S24.2: the official assist always stands, over whatever the rules would say, and one that comes
    // before the lock replaces the rules' pick.
    if (state.adminSettled && state.adminSettled.assister !== goal.officialAssister) {
      silent("Sportmonks names an assister after the admin settled the goal on somebody else (S24.2 against S07.17)");
    }
    return { assister: goal.officialAssister, underReview: false, from: "official", rule: "S24.2" };
  }
  const dubious = isDubious(goal);
  if (state.adminSettled) {
    if (!dubious) silent("the admin settled a goal the rules have since settled on their own");
    return { assister: state.adminSettled.assister, underReview: false, from: "admin", rule: "S24.15" };
  }
  const p = rulesPick(goal);
  // S24.22: once the match locks unsettled, the rules' pick stands, so it is no longer under review.
  return { assister: p.assister, underReview: dubious && !state.locked, from: "rules", rule: p.rule };
}

/** S24.18: what managers see on the goal. Names are the caller's; the reason line is left to him. */
export function assistLabel(a: Assist): "Assist under review" | "no assist" | { assister: PlayerId } {
  if (a.underReview) return "Assist under review";
  return a.assister === null ? "no assist" : { assister: a.assister };
}

/** S24.23: the panel closes for a match's goals once it locks; after that only a points override. */
export function canSettle(goal: Goal, state: AssistState): boolean {
  if (state.locked || !isDubious(goal)) return false;
  if (state.adminSettled) silent("the admin changing a dubious goal he has already settled, before the match locks");
  return true;
}

/** S24.21: the count beside the panel in the admin's menu: the goals waiting for him. */
export function waitingCount(goals: { goal: Goal; state: AssistState }[]): number {
  return goals.filter(({ goal, state }) => !state.locked && !state.adminSettled && isDubious(goal)).length;
}

/**
 * S24.19: who the admin can pick from: the scoring side's players, plus "no assist" (null, last).
 * The approved picture (admin-dubious-goals, "On the pitch") makes that the men on the pitch at the
 * goal's minute, for an own goal those of the side it counts for; it lists ten, not the scorer.
 */
export function panelChoices(
  goal: Goal,
  goalAt: Moment,
  sideItCountsFor: { player: PlayerId; spell: Spell }[],
): (PlayerId | null)[] {
  const men = sideItCountsFor
    .filter((m) => m.player !== goal.scorer && wasOn(m.spell, goalAt))
    .map((m) => m.player);
  const p = rulesPick(goal).assister;
  if (p !== null && !men.includes(p)) {
    silent("the rules' pick had gone off by the goal's minute, so the panel's list leaves him out");
  }
  return [...men, null];
}

// =============================================================================================
// 3. When a match locks (S07.2, S07.16, S24.22). Times are minutes on any one clock.
// =============================================================================================

export type LockInput = {
  fullTime: number;
  /**
   * When the last record of a man who played arrived (full time or earlier: nobody was late).
   * null: one never arrives.
   */
  lastRecordAt: number | null;
  /**
   * null: the match has no dubious goal. Otherwise when the admin settled the last of them, or null
   * if he never does.
   */
  dubious: { lastSettledAt: number | null } | null;
  /** The stat-correction window, an admin setting (S07.2, spec/15). */
  windowMinutes?: number;
  /** The dubious goals lock, an admin setting (S24.22, S15.13). Also S07.16's. */
  dubiousMinutes?: number;
};

export function lockTime(m: LockInput): number {
  const window = m.windowMinutes ?? 60; // S07.2: 1 hour after full time
  const threeHours = m.fullTime + (m.dubiousMinutes ?? 180); // S24.22, S07.16: 3 hours after full time

  // Without a dubious goal.
  // S07.16: a man still missing has his stats worked out and the match locks 3 hours after full time;
  // if his own figures come first, it locks as S07.2 says: an hour after they came.
  const missing = m.lastRecordAt === null || (m.lastRecordAt > m.fullTime && m.lastRecordAt >= threeHours);
  const byRecords = missing
    ? threeHours
    : // S07.2's own examples: full time 17:00, last record 17:40, locks 18:00; only one later than the window adds an hour.
      (m.lastRecordAt as number) <= m.fullTime + window
      ? m.fullTime + window
      : (m.lastRecordAt as number) + window;
  if (m.dubious === null) return byRecords;

  // S24.22: when the admin settles the last one, or 3 hours after full time, whichever comes first.
  const settledAt = m.dubious.lastSettledAt;
  if (settledAt !== null && settledAt < m.fullTime) {
    silent("the admin settles a match's last dubious goal before full time: when does it lock?");
  }
  if (settledAt !== null && settledAt < m.fullTime + window) {
    silent("the admin settles the last dubious goal inside the first hour after full time: at once (S24.22), or at the hour (S07.2, 'locks later')?");
  }
  const byGoals = settledAt !== null && settledAt < threeHours ? settledAt : threeHours;
  if (byRecords > byGoals) {
    silent("a match with both a dubious goal and a late or missing player's record, where the two locks differ");
  }
  return byGoals;
}

// =============================================================================================
// 4. A goal the admin gives to another man (S07.18 to S07.21)
// =============================================================================================

/** Who a goal is down to. The side it counts for never changes, own goal or not. */
export type Credit = { player: PlayerId; ownGoal: boolean };

const sameCredit = (a: Credit, b: Credit) => a.player === b.player && a.ownGoal === b.ownGoal;

/**
 * S07.18, S07.19: may the admin put the goal down to this man? Only before the lock; a man of the
 * side it counts for gets the goal, a man of the other side only an own goal; and only a man who had
 * been on by then (one who has gone off since, or before it, still counts as having been on).
 */
export function canGiveGoalTo(
  to: { onSideItCountsFor: boolean; cameOn: Moment | null },
  asOwnGoal: boolean,
  goalAt: Moment,
  locked: boolean,
): boolean {
  if (locked) return false; // S07.19: points only, by the override (S14.2)
  if (to.onSideItCountsFor === asOwnGoal) return false; // S07.18
  if (to.cameOn === null) return false;
  return before(to.cameOn, goalAt, "a man who came on in the goal's own minute, given the goal");
}

/**
 * S07.18, S07.21: who the goal counts for now. One goal is one credit, so his man never has two.
 * `feedReads`: whom Sportmonks has credited in each read since the move, oldest first, never empty
 * (the first is the read he moved it from).
 * `move`: the admin's move, or null when he made none or gave it back.
 */
export function creditFor(feedReads: Credit[], move: Credit | null): Credit {
  const latest = feedReads[feedReads.length - 1];
  if (move === null) return latest; // S07.18: given back to Sportmonks' scorer
  const agreed = feedReads.some((r) => sameCredit(r, move));
  if (!agreed) return move; // S07.17, S07.21: a third man leaves the admin's move standing
  if (sameCredit(latest, move)) return latest; // S07.21: the move stops counting; he has one goal
  silent("Sportmonks gives a moved goal to the admin's man, then takes it off him again");
}

/** Goals and own goals for one man, from every goal's credit. An own goal is never a goal of his. */
export function goalsOf(player: PlayerId, credits: Credit[]): { goals: number; ownGoals: number } {
  return {
    goals: credits.filter((c) => c.player === player && !c.ownGoal).length,
    ownGoals: credits.filter((c) => c.player === player && c.ownGoal).length,
  };
}

/**
 * The assist on a goal the admin has moved. `asItStands` is the goal with its new scorer (and the
 * kind "ownGoal" if he made it one), its build-up told as it led to HIM.
 * Sportmonks' assist stands (S24.2; the approved pictures admin-matches/1440-goal and
 * 1440-goal-given show the assists unchanged when Saka's goal goes to Havertz). A blank goal is
 * read by the same rules as any other goal down to that man (S24.30).
 */
export function assistOnMovedGoal(asItStands: Goal, state: AssistState & { settledBeforeTheMove?: boolean }): Assist {
  if (state.adminSettled && state.settledBeforeTheMove) {
    silent("a dubious goal the admin settled, then gave to another man: does his assist answer carry over?");
  }
  const a = assist(asItStands, state);
  if (a.assister !== null && a.assister === asItStands.scorer) {
    silent("the admin gives a goal to the man who has its assist");
  }
  return a;
}

/** A finished or live match's goals in order. `side` is the side the goal counts for. */
export type ScoredGoal = { side: "home" | "away"; credit: Credit };

/**
 * S07.11, S07.20: who has the winning goal: the one that put the winners in front for good. Nobody in
 * a draw, for an own goal, or on the losing side, by hand either. Read after any move, so it follows
 * the goal to its new man, and nobody has it once it is made an own goal (S07.20).
 * `handPicked`: the index of the goal the admin ticked, if he did.
 */
export function winningGoalScorer(goals: ScoredGoal[], handPicked: number | null = null): PlayerId | null {
  const home = goals.filter((g) => g.side === "home").length;
  const away = goals.length - home;
  if (home === away) return null;
  const winners = home > away ? "home" : "away";
  let index = -1;
  if (handPicked !== null) {
    index = handPicked;
  } else {
    let lead = 0; // the winners' lead
    goals.forEach((g, i) => {
      const was = lead;
      lead += g.side === winners ? 1 : -1;
      if (was <= 0 && lead > 0) index = i; // in front; the last such goal is for good
    });
  }
  const goal = goals[index];
  if (!goal || goal.side !== winners || goal.credit.ownGoal) return null;
  return goal.credit.player;
}

// =============================================================================================
// 5. Corrections (S07.2, S07.3, S07.13, S07.17, S07.19, spec/14)
// =============================================================================================

/** One stat of one man in one read of the match. */
export type StatRead =
  | { row: "missing" } // the read has no row for him at all
  | { row: "sent"; value?: number }; // his row came; value left out: the feed didn't list the stat

/** The number that counts after a read. `counted` is what counted before it. */
export function statAfterRead(
  counted: number | null,
  read: StatRead,
  o: { handSet: number | null; locked: boolean },
): number | null {
  if (o.locked) return counted; // S07.2: a correction after the lock changes no points
  if (o.handSet !== null) return o.handSet; // S07.17: stands until he clears it
  if (read.row === "missing") return counted; // S07.13: he keeps his last read (null shows "—")
  return read.value ?? 0; // S07.3, spec/14: a stat taken away, or left out of his row, is 0
}

/** S07.2, S15.11: a correction after the lock shows on the feeds page, for 7 days. */
export function lateCorrectionShows(arrivedAfterLock: boolean, daysSinceItCame: number): boolean {
  return arrivedAfterLock && daysSinceItCame < 7;
}

/**
 * A man's assists in a match: one for each goal whose assist is his now, Sportmonks' and the rules'
 * alike (S24.2, S24.15), unless the admin set the figure by hand (S07.17). An official assist taken
 * away before the lock leaves the goal blank, so the rules fill it (S24.2): pass the goals as they
 * stand and this follows.
 */
export function assistsOf(player: PlayerId, assists: Assist[], handSet: number | null = null): number {
  if (handSet !== null) return handSet;
  return assists.filter((a) => a.assister === player).length;
}

/** S24.17, S14.2, S14.4, S14.5: a league's own override of a man's points stands over any later change. */
export function pointsInLeague(scored: number, override: number | null): number {
  return override ?? scored;
}

// =============================================================================================
// 6. Clean sheets and goals conceded for a man who came on or off
//    (S20.32; spec/05, Team instructions: "his club's while he was on the pitch, as in base
//    scoring"; spec/14: "a clean sheet only at 60+"; spec/22)
// =============================================================================================

/**
 * 45+2' is { minute: 45, added: 2 }, before { minute: 46 }. `order` puts two events of the same
 * minute in order, where the timeline gives one.
 */
export type Moment = { minute: number; added?: number; order?: number };
/** `off` null: still on, or on at the end. Kick-off is { minute: 0 }. A sending-off is an `off`. */
export type Spell = { on: Moment; off: Moment | null };

function before(a: Moment, b: Moment, tie: string): boolean {
  if (a.minute !== b.minute) return a.minute < b.minute;
  if ((a.added ?? 0) !== (b.added ?? 0)) return (a.added ?? 0) < (b.added ?? 0);
  if (a.order !== undefined && b.order !== undefined && a.order !== b.order) return a.order < b.order;
  silent(tie + ", with nothing to say which came first");
}

function wasOn(spell: Spell, at: Moment): boolean {
  if (!before(spell.on, at, "a goal in the minute a man came on")) return false;
  return spell.off === null || before(at, spell.off, "a goal in the minute a man went off");
}

/**
 * Goals his club let in while he was on the pitch. None from before he came on or after he went off,
 * a sending-off included: the spec's words are "while he was on the pitch", with no exception.
 * `letIn`: every goal that counts for the other side, his own side's own goals included, so moving a
 * goal to another man or making it an own goal (S07.18) changes nothing here.
 */
export function goalsConceded(spell: Spell | null, letIn: Moment[]): number {
  if (spell === null) return 0; // an unused substitute (S07.4)
  return letIn.filter((g) => wasOn(spell, g)).length;
}

/** spec/14, spec/22: the minutes a clean sheet needs. A number of the rule's, so it can be passed in. */
export const CLEAN_SHEET_MINUTES = 60;

/**
 * S20.32: a clean sheet once he reaches 60 minutes with nothing let in while he is on; taken away if
 * his side concedes while he is still on, kept if they concede after he has gone off. The same rule
 * live (minutes so far, provisional) and at the end.
 */
export function hasCleanSheet(
  spell: Spell | null,
  minutesPlayed: number,
  letIn: Moment[],
  needed: number = CLEAN_SHEET_MINUTES,
): boolean {
  if (spell === null || minutesPlayed < needed) return false;
  // A goal that surely came while he was on settles it, whatever a same-minute one would say.
  const clear = letIn.filter((g) => g.minute !== spell.on.minute && g.minute !== spell.off?.minute);
  return goalsConceded(spell, clear) === 0 && goalsConceded(spell, letIn) === 0;
}

/**
 * S05.16: Keep it tight early is the exception. It goes by his club's half-time score for every
 * starter, even one taken off before the break; a man who came on gets nothing from it.
 */
export function halfTimeForKeepItTight(
  startedInTheLineup: boolean,
  clubLetInByHalfTime: number,
): { cleanSheet: boolean; conceded: number } | null {
  if (!startedInTheLineup) return null;
  return { cleanSheet: clubLetInByHalfTime === 0, conceded: clubLetInByHalfTime };
}

// =============================================================================================
// 7. The football league table (spec/18, The table)
// =============================================================================================

/** One club's row of Sportmonks' standings for a competition, its live ones during matches. */
export type Standing = {
  clubId: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
};

/**
 * S18.2: the columns are Sportmonks' own, never worked out by us, in Sportmonks' order.
 * S18.12: a club's total the admin set stands, whatever its results, until he changes it or goes back
 * to Sportmonks' number (drop it from `setTotals`). It changes Pts only, and the clubs are ranked by
 * points (SPEC.md glossary "table"; row 18: "his points override re-sorting it").
 */
export function leagueTable(rows: Standing[], setTotals: Record<string, number> = {}): Standing[] {
  const feedOrder = [...rows].sort((a, b) => a.position - b.position);
  const changed = (r: Standing) => setTotals[r.clubId] !== undefined && setTotals[r.clubId] !== r.points;
  if (!feedOrder.some(changed)) return feedOrder;

  if (feedOrder.some((r, i) => i > 0 && r.points > feedOrder[i - 1].points)) {
    silent("a set total in a competition whose order isn't points alone (the Scottish Premiership after its split)");
  }
  const total = (r: Standing) => setTotals[r.clubId] ?? r.points;
  for (const a of feedOrder) {
    for (const b of feedOrder) {
      if (a !== b && changed(a) && total(a) === total(b)) {
        silent("two clubs level on points because of a total the admin set (S18.1's tie-breaks are withdrawn)");
      }
    }
  }
  return feedOrder
    .sort((a, b) => total(b) - total(a) || a.position - b.position)
    .map((r, i) => ({ ...r, points: total(r), position: i + 1 }));
}

/**
 * S18.4: while a gameweek is live, how many places a club has moved since it began: up is positive,
 * down negative, 0 shows "–". null when no gameweek is live: nothing shows.
 */
export function placesMoved(
  positionWhenGameweekBegan: number,
  positionNow: number,
  gameweekLive: boolean,
  adminSetATotalSince = false,
): number | null {
  if (!gameweekLive) return null;
  if (adminSetATotalSince) {
    silent("places moved when the admin set or cleared a club's total since the gameweek began");
  }
  return positionWhenGameweekBegan - positionNow;
}

/**
 * S18.4: the table is live during matches and marked provisional "until they are final". SPEC.md row
 * 18 says "while a match is being played".
 */
export function tableIsProvisional(matches: ("toPlay" | "playing" | "fullTimeNotLocked" | "locked")[]): boolean {
  if (matches.includes("playing")) return true;
  if (matches.includes("fullTimeNotLocked")) {
    silent("whether the table is still provisional between full time and the match's lock");
  }
  return false;
}

/** S18.5: how many places each line marks, held per competition as data. The spec prints no numbers. */
export type LinePlaces = { championsLeague: number; europaAndConference: number; relegation: number };

/**
 * S18.5 and its approved picture (premier-league): one line under the Champions League places, a
 * second under the Europa and Conference League places, and one above relegation. Each is given as
 * the position it is drawn under. A competition marking none of a kind has no line for it.
 */
export function tableLines(clubs: number, places: LinePlaces): { under: number; marks: keyof LinePlaces }[] {
  const lines: { under: number; marks: keyof LinePlaces }[] = [];
  if (places.championsLeague > 0) lines.push({ under: places.championsLeague, marks: "championsLeague" });
  if (places.europaAndConference > 0) {
    lines.push({ under: places.championsLeague + places.europaAndConference, marks: "europaAndConference" });
  }
  if (places.relegation > 0) lines.push({ under: clubs - places.relegation, marks: "relegation" });
  return lines;
}
