// The players nobody drafted while they wait to go on waivers (spec/08 `S08.38`), in a file with no
// imports so the screen can show it: the refusal to sign or bid on one (freeAgents.ts,
// waiverClaims.ts), and the player card's line where the button would be.

export const undraftedHeldWords = (name: string) => `Bids on ${name} aren't open yet. Try again later.`;
