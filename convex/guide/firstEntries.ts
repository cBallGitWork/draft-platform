// Claude's first draft of the Guide (spec/23 S23.5, S23.12): the basics and our own mechanics, a
// section at a time down the left. The one-off migrations/guideFirstEntries loads it as the
// Guide's starting entries; from then on the admin's edits win, as the Guide is held as data. Each
// entry stays general, naming no league's own numbers: "[Rules]" points to
// the reader's league (S23.8). Plain text, a blank line between paragraphs (S23.9). No server
// imports, so a test reads it too.

import type { GuideTerm } from "./terms";

/** One entry as drafted: its title down the left, its text, and the term whose hover help it is
 *  or the key a screen's link opens it by (terms.ts). */
export type DraftEntry = { title: string; term?: GuideTerm; text: string };

/** Tactics, the section that also lists an entry per formation and classic side (S23.7). */
export const TACTICS = "Tactics";

/** Every section's drafted entries, in order down the left. */
export const FIRST_GUIDE: readonly { section: string; entries: readonly DraftEntry[] }[] = [
  {
    section: "The basics",
    entries: [
      {
        title: "Draft leagues",
        text: "A draft league is you and your mates, each running a team. Nobody shares a player. Once he's on your team, he's yours until you drop or trade him.\n\nEach gameweek you play one other team head to head. A win is 3 points in the table and a draw is 1, as in real football.",
      },
      {
        title: "Joining with an invite",
        text: "Your commissioner can email you an invite, for a team already in the league or a new one. You join the first time you sign in. It lasts 7 days. If yours has run out or been cancelled, ask your commissioner for a new one.\n\nA league can also have an invite link. Open it, sign in and ask to join. Your commissioner says yes or no, and you get an email once you're in.",
      },
      {
        title: "The draft",
        term: "draft",
        text: "Before the season, the teams take turns picking players until every squad is full. Your queue is your own ranked list. If it's your turn and you're not there, auto-pick takes the top player left on it. When your queue runs out, auto-pick uses the site's ranking.\n\nAuto-pick never takes a player on your do-not-draft list. A player you can't fit in your squad is greyed out.",
      },
      {
        title: "Draft order",
        text: "The draft is a snake. The order flips every round, so the team that picks last in one round picks first in the next.\n\nYour commissioner sets the order, or draws it at random, before the draft starts. If they do neither, teams pick in the order they joined. A team that joins after the order is set goes to the bottom. See [Rules].",
      },
      {
        title: "Squad and line-up",
        text: "Your squad is every player you own. Each gameweek you pick your XI from it. The rest sit on the bench, in an order you set.\n\nYour league sets the squad size and how many of each position it holds. See [Rules].",
      },
      {
        title: "The deadline",
        text: "One deadline each gameweek locks every line-up at once: players, formation, roles and team instructions. Every player locks at the same time.\n\nYour league sets when it falls. See [Rules]. Once it has passed it stays put, even if a match is then postponed.",
      },
      {
        title: "League average",
        text: "With an odd number of teams, one is left without an opponent each gameweek. That team plays the League average instead: the average of every team's score that gameweek. Beat it and you get the 3 points for a win, like any other match.\n\nIt has no line-up and no manager, so there's nobody to scout. Its score moves as the other teams' players score.",
      },
      {
        title: "Table tie-breaks",
        text: "When teams are level on points, the tie-breaks split them: Points for, Head-to-head and Points against. Your league sets their order. See [Rules].\n\nA change to the order counts from the next deadline. Places in gameweeks already played stay as they were.",
      },
      {
        title: "Getting around",
        text: "The button at the top right always names your next job, such as setting your line-up or answering an offer, and takes you there.\n\nThe Guide link beside Feedback opens this page from anywhere.",
      },
    ],
  },
  {
    section: TACTICS,
    entries: [
      {
        title: "Formations",
        text: "Your formation is how your XI stand on the pitch. Pick a preset, such as 4-2-3-1, or a classic formation. A classic formation is a famous side's positions, roles and team instructions, like Keegan's Newcastle.\n\nChange a classic formation's roles or instructions and it becomes custom. Its positions never change. Each formation and classic side has its own entry below.",
      },
      {
        title: "Roles",
        term: "roles",
        text: "Every position on the pitch has a role, the keeper's too. A role is the job you give the player there, such as Poacher, Target man or Wing-back. The pitch shows each player's role under his name.\n\nPress a player's role, on the pitch or in the list, for a menu of every role in that position with his stars in each. Press one to change his role. More about roles, at the foot of the menu, opens the role card. The card shows what each role scores more and less for, and what he'd have scored in it over his recent matches.\n\nA player you move into a position starts in the role he has the most stars for. He can also fill in out of position, up to one row further forward or back than his own. A player who is only a striker never does: he plays up front or not at all. Out of position he has no role and scores by his own position, with no role or instruction points.\n\nWhether your league plays roles is in its [Rules].",
      },
      {
        title: "Role points",
        term: "rolePoints",        text: "A player's role adds or takes away points for how he does its job, on top of his stat points. Each role rewards a few stats and punishes one bad action.\n\nHe gets +1 for each target of those stats he reaches and -1 for each target of the bad action, up to three each way, so a role moves him by 3 points at most in a match. The role card lists the targets. A short appearance off the bench counts the same as a full match.\n\nThe player card shows the net score and both sides, such as \"Poacher: +1\".",
      },
      {
        title: "Stars",
        text: "Stars rank a player in a role against everyone who can play in the same part of the pitch. They go by what he'd have scored in that role over his recent matches. Five stars is the best and half a star the lowest.\n\nA question mark means he hasn't played enough for us to be sure. A dash means he's new to the Premier League and we have no matches for him.\n\nStars are a guide. They never change his points.",
      },
      {
        title: "Suits and Best role",
        term: "bestRole",
        text: "Suits is how many stars he has in the role he plays now. Best role is the role he has the most stars for.\n\nNeither changes his points. They show where he's likely to earn the most.",
      },
      {
        title: "Best XI",
        term: "bestXi",        text: "Best XI picks the strongest eleven for your formation, going by stars. You can change any of it before the deadline.",
      },
      {
        title: "Movement",
        term: "movement",
        text: "A role that gets forward or drifts has movement, a dashed arrow on the pitch showing where he'd go in a real match.\n\nMovement only pictures the role. It never changes his points.",
      },
      {
        title: "Team instructions",        text: "Team instructions set how your whole team plays. You pick one for attacking and one for defending, such as Get it wide and Press high. Each adds points for some stats and takes them away for others, for every player it covers.\n\nYour formation decides which you can pick. Change formation and any instruction the new one doesn't allow is swapped out.\n\nInstructions and roles add up: a pressing forward under Press high earns both.",
      },
      {
        title: "Plans",
        text: "A plan saves a formation, every position's role and both team instructions under a name, to load again later. It holds no players. Load one and your players move into its positions.",
      },
      {
        title: "Auto-subs",
        term: "autoSubs",
        text: "If a player in your XI plays no minutes, the first player in your bench order who can play his position comes on and takes his role. If nobody fits, the first who keeps your formation legal comes on in his own position, in his best role. Failing that, the first who can fill in out of position takes the spot, with no role points.\n\nIf nobody can come on, that position scores nothing. So your bench order matters.",
      },
      {
        title: "Away mode",
        term: "awayMode",        text: "Away mode sets your line-up while you can't. It keeps your last line-up. At each deadline it swaps anyone in your XI who's marked out for the first bench player who fits. It never signs, drops or trades.\n\nYou or your commissioner can switch it on or off, and you can set the last gameweek it runs. The site switches it on for one gameweek if your line-up breaks the rules at the deadline. While it's on, nobody can trade with you, and the table shows your team as Away.",
      },
    ],
  },
  {
    section: "Matchdays",
    entries: [
      {
        title: "Not final",
        term: "notFinal",        text: "Points marked Not final can still change, because a match is still going, its stats aren't all in, or the gameweek's auto-subs aren't done. They're final once the gameweek's points are settled.",
      },
      {
        title: "Live feed",
        term: "liveFeed",        text: "The Live feed lists what's happening in your players' matches, newest first.",
      },
      {
        title: "Not counting",
        text: "Greyed-out points don't count towards the score, like a bench player's when he hasn't come on as an auto-sub.",
      },
      {
        title: "Double gameweeks",        text: "When a club plays twice in a gameweek, a player either scores from both matches or only from his better one. Your league picks which. See [Rules].",
      },
      {
        title: "Overrides",
        text: "Your commissioner can change a player's points or a team's total for a match in your league, with a reason. You see \"Overridden, was\" and the old figure beside it, and the whole league gets a letter in Mail saying what changed and why.",
      },
    ],
  },
  {
    section: "Waivers and trades",
    entries: [
      {
        title: "Released players and bids",
        term: "bids",
        text: "A dropped player is released. Nobody can sign him until bids on him settle. To bid for him, name who you'd drop if your squad is full, or pick \"Nobody, I have room\".\n\nRank your bids. If your first doesn't go through, the next is tried. If two of your bids name the same player to drop and the higher one goes through, the lower one is cancelled. No money changes hands.",
      },
      {
        title: "Bids settle",        text: "Bids settle at set times, in the league's bid order. The team at the front gets first go. Your league sets the times. See [Rules].\n\nYour league picks the bid order. It's the table in reverse, or Rolling, where a team moves to the back once a bid of theirs goes through.",
      },
      {
        title: "Free agents",
        term: "freeAgents",
        text: "A player nobody bids for becomes a free agent once bids settle. Then it's first come, first served until the next deadline. Sign him and, if your squad is full, name who you drop. Both happen at once.",
      },
      {
        title: "Trades and trade review",
        term: "tradeReview",
        text: "Before your draft starts, you can trade one pick for one pick, and nothing else. Once the draft is over, you trade players for players. The other team can accept, turn it down or send a counter-offer.\n\nYour league can let the commissioner stop a trade, or let the other managers vote to stop it. See [Rules]. With either one, an accepted trade sits In review for 24 hours. If nobody stops it by then, it goes through. If it's the commissioner's call and you don't like a trade, have a word with them before time's up.",
      },
    ],
  },
  {
    section: "Scouting",
    entries: [
      {
        title: "Scouts and reports",
        text: "Each team has a few scouts. Send one to a player and his report, a few plain sentences on him, is ready 24 hours later.",
      },
      {
        title: "Leaders",
        text: "Leaders ranks your league's teams by their season total in the stat you pick. To see how players have done lately, use the Players tab and pick a Period.",
      },
    ],
  },
  {
    section: "Scoring",
    entries: [
      {
        title: "Stat points",
        term: "statPoints",        text: "Stat points are what a player earns under the site's scoring for what he does: so many for a goal, an assist or a clean sheet, as in Fantasy Premier League. Add his role points for his total in the match.\n\nThe Table page's [Scoring] tab shows which stats count in your league and what each is worth.",
      },
      {
        title: "Scoring changes",        text: "A change to the site's scoring is announced seven days before it starts, saying what changes and why. A mistake in a value is fixed at once instead. The fix counts for the whole gameweek under way, including matches already played. Gameweeks already finished stay as they were.\n\nThe Rule balance lab, in each change's notes, tests every role on real past matches. It shows whether any role scores too much or too little.",
      },
    ],
  },
];
