import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { starterLabelOf } from "../../../convex/lineup/roles";
import { playerCardPath } from "../../playerCard/paths";
import { useEscapeCloses } from "../../shared/useEscapeCloses";
import { FormPoints } from "../../ui/FormPoints";
import { ClubShort } from "../../ui/ClubName";
import { MoreLink } from "../../ui/MoreLink";
import { CloseButton, Panel, Problem } from "../../ui/Panel";
import { Placeholder } from "../../ui/Placeholder";
import type { LastGameweek, SquadNumberChanges } from "../seam";
import { LastGameweekBlock } from "../LastGameweekBlock";
import { StarRating } from "../../ui/StarRating";
import { starsIn } from "../../../convex/shared/bestRole";
import { benchBestRole, placeOf } from "../tactics/lineupEdits";
import { ROLE_FIT_SUBJECT } from "../tactics/words";
import { tacticsLink } from "../tactics/paths";
import type { Tactics } from "../tactics/seam";
import { SquadNumberBox, type Numbering } from "./SquadNumberBox";
import { PositionChipRow } from "../../ui/PositionChip";
import { StatusLine } from "../../ui/StatusLine";
import { Figure, GoneWords, NextMatches } from "../SquadCells";
import type { Row } from "./SquadTable";
import { replaceLink } from "../../scouting/paths";
import {
  benchedInWords,
  bestRoleNotRatedLabel,
  closePanelLabel,
  formLabel,
  gameweekShort,
  gameweekWords,
  lastWords,
  panelNumberWords,
  panelRows,
  playerCardWords,
  replaceWords,
  seasonNoteWords,
  seasonWords,
  setRoleWords,
  signedWords,
  startingInWords,
  startingWords,
  THIS_SEASON,
} from "./words";

// A player's season panel, on top of the Squad tab's right-hand column once his row is tapped (its
// approved picture, 1440-selected.png): his squad number to change (#13), his season, his Last GW
// block (S12.44), and the placeholders for what isn't held or settled yet (the README's
// placeholders). The cross, or Escape, closes it.

/** A placeholder in a panel row: the size of a short box. */
const ROW_PLACEHOLDER = "h-5 w-24";

/** His Drop, asked once more, with a button `before` it and one `beside` it on its row: the player card's own, which the route
 *  hands the tab (`S08.45`). */
export type DropAction = (player: Pick<Row, "playerId" | "name">, before: ReactNode, beside: ReactNode) => ReactNode;

export function SquadPlayerPanel({
  leagueId,
  player,
  scoresRoles,
  tactics,
  numbers,
  numbering,
  lastGameweek,
  dropAction,
  onClose,
}: {
  leagueId: Id<"leagues">;
  player: Row;
  /** Whether the league plays roles (gameMode.ts): his role rows and Set his role stand only there. */
  scoresRoles: boolean;
  tactics: Tactics | undefined;
  numbers: SquadNumberChanges;
  /** The tab's own, so a refusal outlives this panel (#4169). */
  numbering: Numbering;
  lastGameweek: LastGameweek | undefined;
  dropAction: DropAction;
  onClose(): void;
}) {
  const { change, problemOf } = numbering;
  useEscapeCloses(onClose);
  // His role is set on Tactics, shut until the draft is done (S05.106).
  const setsRoles = scoresRoles && tactics?.kind !== "stillToDraft";
  return (
    <Panel
      title={player.name}
      beside={
        <span>
          <ClubShort club={player.club} />
          {player.number !== null && panelNumberWords(player.number)}
        </span>
      }
      aside={
        <CloseButton label={closePanelLabel(player.name)} close={onClose} className="text-lead font-bold lg:min-h-0 lg:min-w-0" />
      }
    >
      <StatusLine player={player} />
      <GoneWords player={player} className="block px-3 py-1" />
      <h3 className="bg-head px-3 font-bold text-ground">{THIS_SEASON}</h3>
      <Problem problem={problemOf(player.playerId)} />
      <dl className="grid grid-cols-facts items-center gap-x-4 gap-y-1 px-3 py-2">
        <Fact term={panelRows.number}>
          <SquadNumberBox player={player} change={change} save={(number) => numbering.send(player, () => numbers.set(leagueId, player.playerId, number))} />
        </Fact>
        <Fact term={panelRows.points}>
          <span className="text-muted">{seasonWords}</span> <Figure points={player.seasonPoints} /> {scoresRoles && <span className="text-muted">{seasonNoteWords} </span>}
          <span className="text-muted">{lastWords}</span>{" "}
          <Figure points={player.lastGameweekPoints} />
        </Fact>
        <Fact term={panelRows.form}>
          <FormPoints form={player.form} label={formLabel(player.form.length)} />
        </Fact>
        <Fact term={panelRows.started}>
          <Figure points={player.started} />
        </Fact>
        {scoresRoles && (
          <Fact term={panelRows.rolePoints}>
            <Figure points={player.rolePoints} words={signedWords} />
          </Fact>
        )}
        <Fact term={panelRows.plays}>
          <PositionChipRow positions={player.positions} />
        </Fact>
        {setsRoles && (
          <Fact term={panelRows.bestRole}>
            <BestRole tactics={tactics} playerId={player.playerId} />
          </Fact>
        )}
        <Fact term={panelRows.next}>
          <NextMatches matches={player.nextFixtures} />
        </Fact>
        <GameweekPlace tactics={tactics} playerId={player.playerId} />
      </dl>
      <LastGameweekBlock lastGameweek={lastGameweek} />
      <div className="flex flex-wrap items-center gap-2 px-3 pb-2">
        {/* Set his role opens Tactics with him selected (the README, Answered; #1008), once it is open. */}
        {dropAction(
          player,
          setsRoles && (
            <Link {...tacticsLink(player.playerId)} className="secondary-action">
              {setRoleWords}
            </Link>
          ),
          <Link {...replaceLink(player.playerId, player.positions[0])} className="secondary-action">
            {replaceWords}
          </Link>,
        )}
        <span className="ml-auto">
          <MoreLink to={playerCardPath(leagueId, player.playerId)}>{playerCardWords}</MoreLink>
        </span>
      </div>
    </Panel>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-soft">{term}</dt>
      <dd>{children}</dd>
    </>
  );
}

/** The role he has the most stars for at his main position's slot, with his stars for it, as the
 *  Tactics bench's Best role (spec/05 Roles). His stars come with the lineup being set, so with
 *  none open to set (the season over) it stays the placeholder. */
function BestRole({ tactics, playerId }: { tactics: Tactics | undefined; playerId: number }) {
  const member = tactics?.kind === "open" ? tactics.squad.find((each) => each.playerId === playerId) : undefined;
  const best = member === undefined ? undefined : benchBestRole(member);
  if (member === undefined || best === undefined) return <Placeholder label={bestRoleNotRatedLabel} className={ROW_PLACEHOLDER} />;
  return (
    <span className="flex items-center gap-2">
      {best.role.name}
      <StarRating stars={starsIn(best.cell, best.role.key, member.stars)} subject={ROLE_FIT_SUBJECT} />
    </span>
  );
}

/** Where he stands in the gameweek being set: his slot (none in a classic league), or his place on the bench. Nothing while
 *  no lineup is open to set. */
function GameweekPlace({ tactics, playerId }: { tactics: Tactics | undefined; playerId: number }) {
  if (tactics?.kind !== "open") return null;
  const place = placeOf(tactics.lineup, playerId);
  if (place === null) return null;
  const where = !("starter" in place) ? benchedInWords(place.benchIndex + 1) : tactics.mode.classic ? startingWords : startingInWords(starterLabelOf(place.starter), place.starter.lane);
  return (
    <>
      <dt className="text-soft">
        <abbr title={gameweekWords(tactics.gameweek)} className="no-underline">
          {gameweekShort(tactics.gameweek)}
        </abbr>
      </dt>
      <dd>{where}</dd>
    </>
  );
}

