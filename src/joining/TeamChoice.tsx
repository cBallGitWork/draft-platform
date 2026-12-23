import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { InvitesPageData } from "./seam";
import { newTeamWords, noTeamWords, pickATeamWords } from "./words";

/** The value standing for a new team among the choices. */
const NEW_TEAM = "";
/** The value standing for no team chosen, once the one picked has gone. */
const NOT_PICKED = "notPicked";

/** The team an invite or an approval is for (spec/15): a new team while the league has room, or a
 *  vacated one. The first on offer until one is picked; then only the one picked, so once it has
 *  gone, as when a co-commissioner fills it, nothing is chosen until another is picked. */
export function useTeamChoice(page: InvitesPageData) {
  const options = [
    ...(page.hasRoom ? [{ value: NEW_TEAM, label: newTeamWords }] : []),
    ...page.teams.filter((team) => team.managerEmail === null).map((team) => ({ value: team.teamId, label: team.name })),
  ];
  const [picked, choose] = useState<string | null>(null);
  const value = (picked === null ? options[0] : options.find((option) => option.value === picked))?.value;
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
