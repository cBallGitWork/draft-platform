// A player whose bids have closed (spec/08 `S08.39`): his run's minute has passed and it is still to
// be made. In a file with no imports so the screen can show it: the refusal to bid on him
// (waiverClaims.ts), and the player card's line where the button would be.

export const bidsClosedWords = (name: string) => `Bids on ${name} have closed. If nobody wins him, he's a free agent once they settle.`;
