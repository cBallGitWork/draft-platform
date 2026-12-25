import { andListWords } from "../shared/moments";
import type { DailyNews, Words } from "./letterShape";
import { personMark } from "../shared/siteMark";

// The day's one letter for who joined and whose Away mode went on or off (S16.18), in one place for
// Craig to change. Its first news of the day reads as that event's own letter (letterWords.ts,
// ../lineup/autoTeamWords.ts); these are its words once there is more than one.

/** "Sam (Rovers)", with `note` after the team when there is one, or the team alone with no manager. */
function whoWords({ email, teamName }: DailyNews, note?: string): string {
  const inside = [...(email === null ? [] : [teamName]), ...(note === undefined ? [] : [note])];
  const name = email === null ? teamName : personMark(email);
  return inside.length === 0 ? name : `${name} (${inside.join(", ")})`;
}

const untilWords = (endsAfter: number | null) => (endsAfter === null ? undefined : `until after gameweek ${endsAfter}`);

/** The day's letter telling all of `news`, two or more. */
export function dailyLetter(news: readonly DailyNews[]): Words {
  const joined = news.flatMap((item) => (item.what === "joined" ? [whoWords(item)] : []));
  const away = news.flatMap((item) => (item.what === "away" ? [whoWords(item, untilWords(item.endsAfter))] : []));
  const back = news.flatMap((item) => (item.what === "back" ? [whoWords(item)] : []));
  const switched = away.length + back.length > 0;
  const line = (label: string, who: readonly string[]) => (who.length === 0 ? [] : [`${label}: ${andListWords(who)}.`]);
  return {
    subject: !switched ? `${joined.length} managers joined` : joined.length === 0 ? "Away mode changes" : "New managers and Away mode",
    body: [...line("Joined", joined), ...line("In Away mode", away), ...line("Out of Away mode", back)].join("\n"),
  };
}

/** `news` with `latest` told too: a team's newest Away mode switch replaces its last, as a manager's
 *  newest team does. */
export function withNews(news: readonly DailyNews[], latest: DailyNews): DailyNews[] {
  const replaced = (item: DailyNews) =>
    latest.what === "joined" ? item.what === "joined" && item.email === latest.email : item.what !== "joined" && item.teamId === latest.teamId;
  return [...news.filter((item) => !replaced(item)), latest];
}
