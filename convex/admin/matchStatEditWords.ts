/** Why setting or clearing a man's stat by hand is refused, as the admin is told it (spec/07 S07.13,
 *  S07.17, S07.19). */
export const matchStatEditRefusals = {
  locked: "That match has locked, so its stats can't be changed. Change his points instead.",
  noRecord: "He has no record in that match.",
  notAStat: "That isn't a stat we keep.",
  notAFigure: "A stat has to be a whole number, 0 or more.",
  notSet: "You haven't set that stat by hand.",
} as const;
