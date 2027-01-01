// A new team's name until its manager names it (spec/13, Teams): leagues/teams.ts gives it, and
// League home asks for a name while a team still has it (S12.80).

/** A new team's name until its manager renames it: "Team 3". */
export const teamNumbered = (number: number) => `Team ${number}`;

/** Whether `name` is one `teamNumbered` gives, so its manager has yet to name the team (S12.80). */
export function isNumberedName(name: string): boolean {
  const number = Number(name.match(/\d+$/)?.[0]);
  return number > 0 && name === teamNumbered(number);
}
