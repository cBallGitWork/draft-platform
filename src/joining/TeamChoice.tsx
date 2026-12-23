import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { InvitesPageData } from "./seam";
import { newTeamWords, noTeamWords, pickATeamWords } from "./words";

/** The value standing for a new team among the choices. */
const NEW_TEAM = "";
/** The value standing for no team chosen, once the one the box held has gone. */
const NOT_PICKED = "notPicked";

/** The team an invite or an approval is for (spec/15): a new team while the league has room, or a
 *  vacated one. The first on offer when the box is first drawn with any, until another is picked.
 *  `first` is the vacated team the page's address asks for, when it is on offer.
 *  Either way it holds: once that one has gone, as when a co-commissioner fills it, nothing is
 *  chosen until another is picked, so nobody goes to a team the commissioner never saw. */
export function useTeamChoice(page: InvitesPageData, first?: Id<"teams">) {
  const options = [
    ...(page.hasRoom ? [{ value: NEW_TEAM, label: newTeamWords }] : []),
    ...page.teams.filter((team) => team.managerEmail === null).map((team) => ({ value: team.teamId, label: team.name })),
  ];
  const [held, choose] = useState<string | null>(null);
  if (held === null && options.length > 0) choose((options.find(({ value }) => value === first) ?? options[0]).value);
  const value = options.find((option) => option.value === held)?.value;
  /** The vacated team chosen, or null for a new team; undefined when nothing is chosen. */
  const teamId = value === undefined ? undefined : value === NEW_TEAM ? null : (value as Id<"teams">);
  return { options, value, choose, teamId };
}

export function TeamSelect({ id, label, choice }: { id: string; label: string; choice: ReturnType<typeof useTeamChoice> }) {
  if (choice.options.length === 0) return <p className="text-muted">{noTeamWords}</p>;
  return (
    <>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <select id={id} value={choice.value ?? NOT_PICKED} onChange={(event) => choice.choose(event.target.value)} className="text-box">
        {choice.value === undefined && (
          <option value={NOT_PICKED} disabled>
            {pickATeamWords}
          </option>
        )}
        {choice.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </>
  );
}
