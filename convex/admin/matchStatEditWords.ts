/** Why setting or clearing a player's stat by hand, or moving a goal, is refused, as the admin is told
 *  it (spec/07 S07.13, S07.17, S07.18, S07.19). */
export const matchStatEditRefusals = {
  locked: "That match is locked. Change his points instead.",
  noRecord: "We have no stats for him in that match.",
  notAStat: "That isn't a stat we keep.",
  notAFigure: "A stat has to be a whole number, 0 or more.",
  notSet: "You haven't set that stat by hand.",
  notAGoal: "That can't be moved. Only a goal with a named scorer can, never an own goal.",
  notOnBySide: "He wasn't on for the scoring side when it went in.",
  notMoved: "That goal hasn't been moved.",
} as const;
