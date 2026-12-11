// Run waivers now's lock line (spec/08 `S08.31`; Craig's answers on #2865), in a file with no
// imports so the screen can show it: the refusal in the lock (waiverRunNow.ts), and the greyed
// button's line on Commissioner › Gameweeks.

/** From the deadline until the gameweek's last match, naming the gameweek under way. */
export const waiversLockedWords = (gameweek: number) => `Waivers can't run from the deadline until GW${gameweek}'s last match.`;
