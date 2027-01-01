import { Link } from "@tanstack/react-router";
import { useId, useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { clubResultOf, goalsOf } from "../../convex/football/clubs/clubFixtures";
import { useMinute } from "../shared/useMinute";
import { gameweekShort } from "../shared/when/words";
import { ClubMark } from "../ui/ClubName";
import { ColumnHeads } from "../ui/ColumnHeads";
import { FormChips, ResultChip } from "../ui/FormChips";
import { Loading, PAGE_STACK, PageSection, Panel, PANEL_BODY, PanelNote } from "../ui/Panel";
import { PageNotice } from "../ui/pageNotice";
import { Placeholder } from "../ui/Placeholder";
import { ClubLink } from "./ClubLink";
import { SquadTab, TopScorers } from "./ClubSquad";
import { MatchState } from "./MatchState";
import { CompetitionTabs } from "./CompetitionTabs";
import { footballLink, matchPath } from "./paths";
import type { ClubPageData, ClubPageFixture, CompetitionSeam } from "./seam";
import {
  backToFootballLabel,
  capacityWords,
  CLUB_DETAIL_HEADS,
  CLUB_TABS,
  CLUB_TITLE,
  clubFixtureColumns,
  clubTabsLabel,
  clubTabWords,
  competitionSeasonWords,
  dayWords,
  daysAwayWords,
  detailNotHeldLabel,
  FOOTBALL_TITLE,
  goalsWords,
  kickoffDayWords,
  kickoffWords,
  loadingClubWords,
  matchLinkLabel,
  NEXT_MATCH_TITLE,
  noClubFixturesWords,
  noClubWords,
  noNextMatchWords,
  notInTableWords,
  placeWords,
  pointsShortWords,
  PREMIER_LEAGUE_TITLE,
  previousGlyph,
  scoreWords,
  toBeConfirmed,
  venueShort,
  venueWords,
  type ClubDetail,
  type ClubTab,
} from "./words";

/** A real club's page under Football (spec/18, Club pages; the approved pictures): the club on its
 *  title plate, its place, form, ground and manager, over the tabs (`S18.7`); the Squad tab, its
 *  players in the league's numbers (`S18.8`), or the Fixtures tab, its matches this season, each
 *  opening its match page (`S18.9`); and beside either, its next match as an opponent card and its
 *  top scorers. No difficulty colours. */
export function ClubPage({ league, seam, clubCode }: { league: LeagueSummary; seam: CompetitionSeam; clubCode: number }) {
  const page = seam.useClub(league.leagueId, clubCode);
  const squad = seam.useClubSquad(league.leagueId, clubCode);
  const [tab, choose] = useState<ClubTab>("squad");
  const nameId = useId();
  if (page === undefined || page === null) {
    return (
      <PageSection title={CLUB_TITLE} className="bg-panel">
        {page === undefined ? <Loading className="px-3 py-2">{loadingClubWords}</Loading> : <PanelNote>{noClubWords}</PanelNote>}
      </PageSection>
    );
  }
  return (
    <section aria-labelledby={nameId} className={PAGE_STACK}>
      <ClubPlate nameId={nameId} page={page}>
        <CompetitionTabs label={clubTabsLabel} tabs={CLUB_TABS} words={clubTabWords} chosen={tab} choose={choose} onPlate />
      </ClubPlate>
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-club">
        {tab === "squad" ? <SquadTab leagueId={league.leagueId} squad={squad} /> : <ClubFixtures leagueId={league.leagueId} club={page.club} next={page.next} fixtures={page.fixtures} />}
        <div className="grid gap-2">
          <NextMatch leagueId={league.leagueId} next={page.next} />
          <TopScorers leagueId={league.leagueId} squad={squad} />
        </div>
      </div>
    </section>
  );
}

/** The page's title plate: back to Football, the club's mark, its name over its place, points and
 *  form, then its ground and manager, and under them all the tabs, `children`. */
function ClubPlate({ nameId, page: { club, position, points, form }, children }: { nameId: string; page: ClubPageData; children: ReactNode }) {
  return (
    <div className="bg-plate pb-0.5 shadow-bevel-plate">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 pt-2 pb-1.5">
        <Link {...footballLink(null)} aria-label={backToFootballLabel} className="flex min-h-tap min-w-tap items-center gap-1 text-soft hover:text-fact lg:min-h-0 lg:min-w-0">
          <span aria-hidden="true">{previousGlyph}</span>
          {FOOTBALL_TITLE}
        </Link>
        <ClubMark code={club.code} size="heading" />
        <div>
          <h1 id={nameId} className="text-title display-face">
            {club.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3">
            <p className="text-soft">
              <TablePlace position={position} />
              {points !== null && (
                <>
                  , <span className="font-bold text-figure">{points}</span> {pointsShortWords(points)}
                </>
              )}
            </p>
            <FormChips form={form} />
          </div>
        </div>
        <ClubDetails club={club} />
        <PageNotice className="ml-auto" />
      </div>
      {children}
    </div>
  );
}

/** A club's place in the table: "2nd Premier League", or a dash for one no longer in it. */
function TablePlace({ position }: { position: number | null }) {
  return (
    <>
      {position === null ? notInTableWords : <span className="font-bold text-figure">{placeWords(position)}</span>} {PREMIER_LEAGUE_TITLE}
    </>
  );
}

/** The club's stadium, its capacity and its manager on the plate (`S18.7`), each one the feed hasn't
 *  sent a greyed placeholder in its place. */
function ClubDetails({ club }: { club: ClubPageData["club"] }) {
  const detail = (which: ClubDetail, words: string | undefined) => words ?? <Placeholder label={detailNotHeldLabel(which)} className="h-3.5 w-20 align-middle" />;
  return (
    <p className="text-soft sm:ml-6 sm:border-l sm:border-plate-rule sm:pl-4">
      {detail("stadium", club.stadium)}, {detail("capacity", club.capacity === undefined ? undefined : capacityWords(club.capacity))}. {CLUB_DETAIL_HEADS.manager}:{" "}
      <span className="text-fact">{detail("manager", club.manager)}</span>
    </p>
  );
}

/** The opponent card (`S18.7`): who the club meets next and where, when and how many days away, the
 *  kickoff opening the match page, and their table place and form. */
function NextMatch({ leagueId, next }: { leagueId: LeagueSummary["leagueId"]; next: ClubPageData["next"] }) {
  const now = useMinute();
  return (
    <Panel title={NEXT_MATCH_TITLE}>
      {next === null ? (
        <PanelNote>{noNextMatchWords}</PanelNote>
      ) : (
        <div className={PANEL_BODY}>
          <div className="flex items-center gap-2">
            <ClubMark code={next.opponent.code} size="panel" />
            <div>
              <p className="text-lead font-semibold">
                <ClubLink club={next.opponent} leagueId={leagueId} /> {venueWords(next.atHome)}
              </p>
              <p className="text-soft">
                {next.gameweek !== null && `${gameweekShort(next.gameweek)}, `}
                <Link to={matchPath(next.fixtureCode)} className="inline-flex min-h-tap items-center text-soft lg:min-h-0">
                  {kickoffDayWords(next.kickoff)}
                </Link>
                , <span className="text-derived">{daysAwayWords(next.kickoff, now)}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-soft">
              <TablePlace position={next.opponentPosition} />
            </p>
            <FormChips form={next.opponentForm} />
          </div>
        </div>
      )}
    </Panel>
  );
}

/** The Fixtures tab's cells, at the picture's widths on the desk, the opponent taking the rest. */
const FIXTURE_CELLS: Record<keyof typeof clubFixtureColumns, string> = {
  gameweek: "px-2 text-left lg:w-22.5",
  date: "px-2 text-left lg:w-45",
  opponent: "px-2 text-left",
  venue: "px-2 text-left lg:w-20",
  result: "px-2 text-left lg:w-65",
};

/** The Fixtures tab (`S18.9`): every match the club plays this season, in kickoff order, with its
 *  gameweek, date, opponent, home or away, and its result or kick-off opening its match page; the
 *  next one lit, under the heavier line. */
function ClubFixtures({ leagueId, club, next, fixtures }: { leagueId: LeagueSummary["leagueId"]; club: ClubPageData["club"]; next: ClubPageData["next"]; fixtures: ClubPageData["fixtures"] }) {
  const firstKickoff = fixtures[0]?.kickoff ?? null;
  return (
    <Panel title={clubTabWords.fixtures} aside={firstKickoff === null ? undefined : <span className="text-soft">{competitionSeasonWords(firstKickoff)}</span>}>
      {fixtures.length === 0 ? (
        <PanelNote>{noClubFixturesWords}</PanelNote>
      ) : (
        <table className="w-full border-collapse">
          <ColumnHeads columns={clubFixtureColumns} classOf={(column) => `py-0.5 ${FIXTURE_CELLS[column]}`} />
          <tbody>
            {fixtures.map((fixture) => {
              const isNext = fixture.fixtureCode === next?.fixtureCode;
              return (
                <tr key={fixture.fixtureCode} aria-current={isNext || undefined} className={`text-soft lg:h-row ${isNext ? "border-t-2 border-group-rule bg-row-lit" : "border-t border-panel-rule"}`}>
                  <td className={`${FIXTURE_CELLS.gameweek} ${isNext ? "font-semibold text-fact" : ""}`}>{fixture.gameweek === null ? "" : gameweekShort(fixture.gameweek)}</td>
                  <td className={FIXTURE_CELLS.date}>{fixture.kickoff === null ? <ToBeConfirmed /> : dayWords(fixture.kickoff)}</td>
                  <th scope="row" className={`${FIXTURE_CELLS.opponent} font-semibold`}>
                    <ClubMark code={fixture.opponent.code} />
                    <ClubLink club={fixture.opponent} leagueId={leagueId} />
                  </th>
                  <td className={FIXTURE_CELLS.venue}>
                    <abbr title={venueShort(fixture.atHome).long} className="no-underline">
                      {venueShort(fixture.atHome).short}
                    </abbr>
                  </td>
                  <td className={FIXTURE_CELLS.result}>
                    <FixtureResult club={club} fixture={fixture} isNext={isNext} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/** A match waiting for its date. */
function ToBeConfirmed() {
  return (
    <abbr title={toBeConfirmed.long} className="no-underline">
      {toBeConfirmed.short}
    </abbr>
  );
}

/** A match's result from the club's side, its chip and score once at full time; the clock and the
 *  score while it is played; its kick-off before, the next one's with how many days away; a link to
 *  its match page all the same. */
function FixtureResult({ club, fixture, isNext }: { club: ClubPageData["club"]; fixture: ClubPageFixture; isNext: boolean }) {
  const now = useMinute();
  const goals = goalsOf(fixture);
  const result = clubResultOf(fixture);
  const [home, away] = fixture.atHome ? [club, fixture.opponent] : [fixture.opponent, club];
  return (
    <>
      <Link
        to={matchPath(fixture.fixtureCode)}
        aria-label={matchLinkLabel(home.name, away.name, goalsWords(fixture.score))}
        className={`inline-flex min-h-tap min-w-tap items-center gap-2 lg:min-h-0 lg:min-w-0 ${goals === null ? "text-soft" : ""}`}
      >
        {goals === null ? (
          fixture.kickoff === null ? (
            <ToBeConfirmed />
          ) : (
            kickoffWords(fixture.kickoff)
          )
        ) : (
          <>
            {result === null ? <MatchState kickoff={fixture.kickoff} score={fixture.score} /> : <ResultChip result={result} />}
            <span className="font-semibold whitespace-nowrap">{scoreWords(goals.scored, goals.conceded)}</span>
          </>
        )}
      </Link>
      {isNext && fixture.kickoff !== null && (
        <>
          , <span className="text-derived">{daysAwayWords(fixture.kickoff, now)}</span>
        </>
      )}
    </>
  );
}
