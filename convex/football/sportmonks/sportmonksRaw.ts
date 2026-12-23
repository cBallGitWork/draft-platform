// Sportmonks' v3 payloads (#1391), as much of each as football/sportmonks/ reads: the league,
// squads, schedule and live reads checked against real reads on 10 Nov 2026, the venue, coaches,
// sidelined and positions includes as Sportmonks' docs give them. Types only: a body of another
// shape throws where it is read.
// scripts/record-match.mjs loads this under plain node: import only types.

import type { SideTeamStats } from "../matchTeamStats";

export interface RawSeason { id: number; name: string }
export interface RawLeague { id: number; currentseason?: RawSeason | null; seasons?: RawSeason[] }
/** A position as Sportmonks names it: its broad one ("Defender") or its detailed one ("Centre Back"). */
export interface RawPosition { id: number; name: string }
export interface RawPlayer {
  id: number;
  name: string;
  display_name?: string | null;
  common_name?: string | null;
  /** "2001-09-05"; null for a man Sportmonks has none for. */
  date_of_birth?: string | null;
  /** His photo, "https://cdn.sportmonks.com/images/soccer/players/8/262280.png", or Sportmonks'
   *  stand-in (`SPORTMONKS_NO_PHOTO`) where it has none. */
  image_path?: string | null;
  /** Asked for only by the positions read (`players.player.position;players.player.detailedPosition`). */
  position?: RawPosition | null;
  detailedposition?: RawPosition | null;
}
/** A man's spell in a squad: `start` "2026-07-01", the day he joined it, and his shirt number there. */
export interface RawSquadMan { player_id: number; start?: string | null; jersey_number?: number | null; player?: RawPlayer | null }
/** What keeps a man out (#1420): an injury or a suspension, its `type` naming it ("Hamstring
 *  Injury", "Red Card Suspension"). `end_date` is the expected return where Sportmonks sends one;
 *  `completed` is true once he is back. */
export interface RawSideline {
  id: number;
  player_id: number;
  /** "injury" or "suspension", as Sportmonks' docs give it. */
  category?: string | null;
  /** "2026-11-22". */
  end_date?: string | null;
  completed?: boolean | null;
  type?: { id: number; name: string } | null;
}
/** A club's home ground (`venue`). */
export interface RawVenue { id: number; name: string; capacity?: number | null }
export interface RawCoach { id: number; name: string; display_name?: string | null; common_name?: string | null }
/** A spell of a coach at a club (`coaches.coach`): `active` while he is there, `start` "2026-06-01". */
export interface RawTeamCoach { id: number; coach_id: number; active?: boolean | null; start?: string | null; coach?: RawCoach | null }
export interface RawTeam {
  id: number;
  name: string;
  short_code: string | null;
  players?: RawSquadMan[];
  sidelined?: RawSideline[];
  venue?: RawVenue | null;
  coaches?: RawTeamCoach[];
}
export interface RawParticipant { id: number; name?: string | null; short_code?: string | null; meta?: { location?: string } }
export interface RawScore { description: string; score: { goals: number; participant: string } }
/** One period of a match, "1st-half" or "2nd-half", sent once it begins. */
export interface RawPeriod { description?: string; ticking?: boolean; minutes?: number | null }
export interface RawDetail { type_id: number; data?: { value?: unknown } }
export interface RawLineup {
  player_id: number;
  team_id: number;
  /** His name as the commentary names him (#2811). */
  player_name?: string | null;
  /** 11 named to start, 12 on the bench. */
  type_id: number;
  formation_field: string | null;
  formation_position: number | null;
  details?: RawDetail[];
  /** Asked for only by a past season's load (`lineups.player`). */
  player?: RawPlayer | null;
  /** Asked for only by the positions read (`lineups.detailedPosition`). */
  detailedposition?: RawPosition | null;
}
/** A side's formation in a match, "4-2-3-1". */
export interface RawFormation { participant_id: number; formation: string }
export interface RawEvent {
  id: number;
  type_id: number;
  participant_id: number | null;
  player_id: number | null;
  related_player_id: number | null;
  result: string | null;
  info: string | null;
  addition: string | null;
  minute: number | null;
  extra_minute: number | null;
  sort_order?: number | null;
}
/** One line of Sportmonks' text commentary (`comments`), Opta's words: "Attempt saved. Bukayo Saka
 *  (Arsenal) right footed shot …". `order` runs with the match; its id doesn't (#2811). */
export interface RawComment {
  id: number;
  comment: string;
  minute: number | null;
  extra_minute: number | null;
  is_goal?: boolean | null;
  order: number | null;
}
/** One of the facts Sportmonks keeps beside a match (`metadata`), as far as the team sheets read them:
 *  each side's formation, or whether the line-ups are confirmed (`METADATA`, sportmonksTeamSheets.ts). */
export interface RawMetadata {
  type_id: number;
  values?: { confirmed?: boolean | null; home?: string | null; away?: string | null } | null;
}
/** One team stat of a match (`statistics`): one side's running total of one type. */
export interface RawTeamStat { type_id: number; participant_id: number; data?: { value?: unknown } | null }
export interface RawFixture {
  id: number;
  round_id: number | null;
  state_id: number;
  /** UTC, "2025-08-02 11:30:00". */
  starting_at: string | null;
  /** Seconds since the epoch. */
  starting_at_timestamp?: number | null;
  participants?: RawParticipant[];
  scores?: RawScore[];
  periods?: RawPeriod[];
  lineups?: RawLineup[];
  events?: RawEvent[];
  comments?: RawComment[];
  /** Asked for only by the live read. */
  statistics?: RawTeamStat[];
  formations?: RawFormation[];
  /** Asked for only by the team sheets read. */
  metadata?: RawMetadata[];
}
export interface RawRound { id: number; name: string; fixtures?: RawFixture[] }
export interface RawStage { id: number; rounds?: RawRound[] }

/** What one six-hourly read hands over: the league with its current season, the season's clubs
 *  with their squads, and its schedule. */
export interface SportmonksPayloads {
  league: RawLeague;
  teams: RawTeam[];
  schedule: RawStage[];
}

/** How Sportmonks names a match's sides: a participant's `meta.location`, and a score's `participant`. */
export const HOME = "home";
export const AWAY = "away";

/** Sportmonks' match state ids (a fixture's `state_id`), by their v3 names. */
export const SM_STATE = {
  notStarted: 1, // NS
  firstHalf: 2, // INPLAY_1ST_HALF
  halfTime: 3, // HT
  breakBeforeExtraTime: 4, // BREAK
  fullTime: 5, // FT
  extraTime: 6, // INPLAY_ET
  afterExtraTime: 7, // AET
  afterPenalties: 8, // FT_PEN
  penalties: 9, // INPLAY_PENALTIES
  postponed: 10, // POSTPONED
  toBeAnnounced: 13, // TBA
  /** From Sportmonks' v3 state list; no abandoned match has been recorded yet (#904). */
  abandoned: 15, // ABANDONED
  delayed: 16, // DELAYED
  awarded: 17, // AWARDED
  extraTimeBreak: 21, // EXTRA_TIME_BREAK
  secondHalf: 22, // INPLAY_2ND_HALF
  penaltyBreak: 25, // PEN_BREAK
} as const;

/** Sportmonks' v3 type for each stat it totals for a side; seen in real reads on 22 Dec 2026. */
export const SM_TEAM_STAT = { shots: 42, shotsOnTarget: 86, possession: 45, corners: 34, yellowCards: 84 } as const satisfies Partial<Record<keyof SideTeamStats, number>>;

/** What a problem names the feed as. */
export const SPORTMONKS = "Sportmonks";
