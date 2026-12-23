// A league's fixed limits, with no imports, so the screens can read them too.

/** How many teams a league may hold (spec/13, Creating a league). */
export const FEWEST_TEAMS = 2;
export const MOST_TEAMS = 20;
/** How many a new league is offered, and a test league has (spec/13 S13.15). */
export const USUAL_TEAMS = 8;
/** How long a team's name may be (spec/13, Teams). */
export const TEAM_NAME_MAX = 30;
/** How long a manager's display name may be, an emoji counting as one (spec/25 S25.3). */
export const DISPLAY_NAME_MAX = 30;
/** How long a league's name may be: the same as a team's (Craig, 22 Oct 2026). */
export const LEAGUE_NAME_MAX = TEAM_NAME_MAX;
/** The most colours a team holds (spec/12 S12.32): the first required, two more optional. */
export const TEAM_COLOURS_MOST = 3;
/** How long a deleted league can be undone before it is gone for good (spec/13, Deleting). */
export const DELETION_UNDO_HOURS = 24;
/** A Premier League squad, the most a league's squad maximum may be (spec/03, Squad make-up: "a
 *  prem squad is 25"). Also the most players one team can hold whatever its league's maximum,
 *  which only warns: a bound for reading a squad (#31). */
export const MOST_IN_SQUAD = 25;
/** Whether a squad holds more than MOST_IN_SQUAD: the one check a claim, a pickup and a trade
 *  are refused on, whatever the league's own maximum. */
export const overMostInSquad = (squad: readonly unknown[]): boolean => squad.length > MOST_IN_SQUAD;
/** Whether a squad of `size` holds as many as the league allows, `maximum` (MOST_IN_SQUAD with no
 *  limit), so a bid or a signing must name who goes (`S08.19`): the server's check and the screens'. */
export const squadIsFull = (size: number, maximum: number | null): boolean => size >= (maximum ?? MOST_IN_SQUAD);
/** The Premier League's clubs, a fixed fact of the competition: a club maximum times these is the
 *  most players a squad can draw on, so a squad maximum above it is refused when saved (#1462). */
export const PREMIER_LEAGUE_CLUBS = 20;
/** The fewest head-to-head games each team may play a gameweek (spec/03: "one, or more"). */
export const GAMES_FEWEST = 1;
/** The lowest a league's limit on players from one club may be, when it has one (spec/03, Squad make-up). */
export const MAX_PER_CLUB_FEWEST = 1;
/** The most leagues "Your leagues" lists, and of each kind of part in one: the closed beta has a
 *  handful. Past it the list says more exist rather than dropping them unsaid (#144). */
export const LEAGUES_SHOWN = 200;
