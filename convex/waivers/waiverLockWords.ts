// The waiver lock (spec/08: "From the deadline until the gameweek's last match is over, there are
// no claims, drops or free agent pickups"), in a file with no imports so the screen can show it: the
// refusals to bid, sign or drop in it (waiverClaims.ts, freeAgents.ts, waivers.ts), and the player
// card's line where the button would be. Signing opens again only when bids next settle, never at
// the last match's full time.

export const bidsLockedWords = "Bids are closed from the deadline until the gameweek's last match is over.";
export const signLockedWords = "Free agents can't be signed from the deadline until bids next settle.";
export const dropLockedWords = "Players can't be dropped from the deadline until the gameweek's last match is over.";
