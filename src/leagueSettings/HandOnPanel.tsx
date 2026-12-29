import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { useChange } from "../shared/useChange";
import { ConfirmButton } from "../ui/ConfirmButton";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { emailOf, NO_ONE_PICKED, PersonPicker, type PersonPick } from "./PersonPicker";
import type { LeagueSettingsSeam, Runners } from "./seam";
import { managerChoiceWords } from "./words";
import {
  confirmHandOn,
  handItOnWords,
  handOnEmailLabel,
  handOnTitle,
  handOnToLabel,
  keepTeamWords,
  pickManagerWords,
  saveFirstWords,
} from "./handOn/words";

/** Hand the league on, beside the League panel (#1975; docs/design/approved/settings/1440-league.png,
 *  -confirm, -unsaved, -no-commissioner). The commissioner or the admin names a new commissioner
 *  (S01.5), the co-commissioner staying on unless it goes to him (S13.17); whoever runs a league with
 *  no commissioner hands that on until its draft (S01.11 to S01.13). To: the co-commissioner, then the
 *  managers in the order they joined, then anyone by email, nobody picked to start. Hand it on asks
 *  first, and waits while the tab has a change not saved. */
export function HandOnPanel({ league, seam, runners, unsaved }: { league: LeagueSummary; seam: LeagueSettingsSeam; runners: Runners; unsaved: boolean }) {
  const [to, setTo] = useState<PersonPick>(NO_ONE_PICKED);
  const { busy, problem, run, clear } = useChange();
  const setUp = league.settingUp === true;
  if (!league.powers.names && !setUp) return null;

  const people = handOnChoices(runners, setUp);
  const email = emailOf(to);
  // The admin, handing on a league he doesn't run, neither stops running it nor keeps a team by it.
  const runsIt = setUp || league.roles.includes("commissioner");
  const keepTeam = runsIt && league.teamName !== null && <p>{keepTeamWords}</p>;
  const saveFirst = unsaved && <span className="text-event">{saveFirstWords}</span>;
  // Greyed as Save is with nothing to save (the approved pictures).
  const greyed = !email || unsaved || busy;
  const nameOf =(email: string) => people.find((person) => person.email === email)?.name ?? email;

  function pick(value: PersonPick) {
    setTo(value);
    clear();
  }
  async function handOn(email: string) {
    if (await run(() => (setUp ? seam.handOnSetUp : seam.nameCommissioner)(league.leagueId, email))) setTo(NO_ONE_PICKED);
  }

  return (
    <Panel title={handOnTitle}>
      <div className={PANEL_BODY}>
        <span aria-hidden>{handOnToLabel}</span>
        <PersonPicker
          label={handOnToLabel}
          emailLabel={handOnEmailLabel}
          noOne={pickManagerWords}
          people={people}
          value={to}
          onChange={pick}
          className="flex flex-col gap-2"
        />
        {/* Keyed on whom it goes to, so a new pick puts the question away. */}
        <ConfirmButton
          key={email ?? ""}
          label={handItOnWords}
          // A change made while it asks greys yes too, so the question says why (#4213).
          asked={{
            question: confirmHandOn(league.name, email ? nameOf(email) : "", runsIt),
            note: (
              <>
                {keepTeam}
                {saveFirst}
              </>
            ),
            yes: handItOnWords,
          }}
          disabled={greyed}
          onYes={() => {
            if (email) void handOn(email);
          }}
          className={greyed ? "action-idle" : "secondary-action"}
          around={(button) => (
            <>
              {keepTeam}
              <span className="flex flex-wrap items-center gap-4">
                {button}
                {saveFirst}
              </span>
            </>
          )}
        />
        <Problem problem={problem} />
      </div>
    </Panel>
  );
}

/** Whom it can go to: the co-commissioner first, then the managers in the order they joined, never
 *  the commissioner, nor whoever hands on a league with no commissioner. */
function handOnChoices({ commissioner, coCommissioner, setUpBy, managers }: Runners, setUp: boolean) {
  const handing = setUp ? setUpBy?.email : commissioner?.email;
  const people = [...(coCommissioner === null ? [] : [coCommissioner]), ...managers.filter(({ email }) => email !== coCommissioner?.email)];
  return people
    .filter(({ email }) => email !== handing && email !== commissioner?.email)
    .map(({ email, name }) => {
      const team = managers.find((manager) => manager.email === email)?.teamName;
      return { email, name, label: team === undefined ? name : managerChoiceWords(name, team) };
    });
}
