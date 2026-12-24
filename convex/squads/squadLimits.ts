// The counts the Squad tab shows (spec/12, My team's tabs), with no imports, so the screens read
// them without loading a server file (ARCHITECTURE.md rule 2; #1715). The Rules view's rows are
// squadRulesView.ts's.

/** How many of his club's next matches a squad row holds (the picture's Next 3; teamSquad.ts). */
export const NEXT_MATCHES_SHOWN = 3;
/** How many gameweeks the Schedule view holds (squadSchedule.ts). */
export const SCHEDULE_GAMEWEEKS = 6;
/** How many gameweeks a player's form holds: the league's latest begun on Squad (teamSquad.ts), and
 *  the latest finished on a club's Squad tab (`S18.8`) and a trade's new offer (`S08.41`). */
export const FORM_GAMEWEEKS = 5;
