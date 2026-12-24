import { byEmailWords } from "./words";

/** The picker's value for no one, and for "Someone else, by email", beside a manager's email, which
 *  never looks like either. */
const NO_ONE = "";
const BY_EMAIL = "by-email";

/** The picker's choice, and the email typed once "Someone else, by email" is picked. */
export type PersonPick = { pick: string; typed: string };
export const NO_ONE_PICKED: PersonPick = { pick: NO_ONE, typed: "" };

/** The pick naming `email`: one of `people`, or anyone else by email; no one for undefined. */
export function pickOf(email: string | undefined, people: readonly { email: string }[]): PersonPick {
  if (email === undefined) return NO_ONE_PICKED;
  return people.some((person) => person.email === email) ? { pick: email, typed: "" } : { pick: BY_EMAIL, typed: email };
}

/** The email a pick names, or null for no one. */
export const emailOf = ({ pick, typed }: PersonPick): string | null => (pick === NO_ONE ? null : pick === BY_EMAIL ? typed.trim() : pick);

/** A choice of person on the League tab (docs/design/approved/settings/1440-league.png): `noOne`
 *  first, then `people`, then "Someone else, by email", which opens the email box. `boxes` sizes the
 *  list and the email box alike; without it each is as wide as `className` lays it out. */
export function PersonPicker({
  label,
  emailLabel,
  noOne,
  people,
  value,
  onChange,
  className,
  boxes = "",
}: {
  label: string;
  emailLabel: string;
  noOne: string;
  people: readonly { email: string; label: string }[];
  value: PersonPick;
  onChange: (value: PersonPick) => void;
  className: string;
  boxes?: string;
}) {
  const box = `text-box ${boxes}`;
  return (
    <div className={className}>
      <select aria-label={label} className={box} value={value.pick} onChange={(event) => onChange({ ...value, pick: event.target.value })}>
        <option value={NO_ONE}>{noOne}</option>
        {people.map((person) => (
          <option key={person.email} value={person.email}>
            {person.label}
          </option>
        ))}
        <option value={BY_EMAIL}>{byEmailWords}</option>
      </select>
      {value.pick === BY_EMAIL && (
        <input type="email" aria-label={emailLabel} className={box} value={value.typed} onChange={(event) => onChange({ ...value, typed: event.target.value })} />
      )}
    </div>
  );
}
