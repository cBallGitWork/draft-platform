// Claude's first draft of the Guide (spec/23 S23.5, S23.12): the basics and our own mechanics, a
// section at a time down the left. The one-off migrations/guideFirstEntries loads it as the
// Guide's starting entries; from then on the admin's edits win, as the Guide is held as data. Each
// entry stays general, naming no league's own numbers: "[Rules]" and "[League settings]" point to
// the reader's league (S23.8). Plain text, a blank line between paragraphs (S23.9). No server
// imports, so a test reads it too.

/** One entry as drafted: its title down the left and its text. */
export type DraftEntry = { title: string; text: string };

/** Tactics, the section that also lists an entry per formation and classic side (S23.7). */
export const TACTICS = "Tactics";

/** Every section's drafted entries, in order down the left. */
export const FIRST_GUIDE: readonly { section: string; entries: readonly DraftEntry[] }[] = [
  {
    section: "The basics",
    entries: [
      {
        title: "Draft leagues",
        text: "A draft league is you and your mates, each running a team. Nobody shares a player: once he's on your team, he's yours until you drop him or trade him.\n\nEach gameweek you play one other team head to head. Win and you get 3 points in the table, draw and you get 1, as in real football.",
      },
      {
        title: "The draft",
        text: "Before the season, the teams take turns picking players until every squad is full. Your queue is your ranked list for the draft: when it's your turn and you're not there, auto-pick takes the top player left on it, then goes by the site's ranking.\n\nPut anyone you never want on your do-not-draft list and auto-pick will leave him. A pick that would break your squad's limits is greyed out.",
      },
      {
        title: "Squad and line-up",
        text: "Your squad is every player you own. Each gameweek you pick your XI from it, and everyone else is on the bench, in an order you set.\n\nHow big a squad is and how many of each position it holds are your league's to set: see [Rules].",
      },
      {
        title: "The deadline",
        text: "One deadline each gameweek locks every line-up: players, formation, roles and team instructions all at once. Nothing locks player by player.\n\nWhen it falls is your league's call: see [League settings]. Once it has passed it stays put, even if a match is then postponed.",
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
        text: "Your formation is how your XI stand on the pitch. Pick a preset, such as 4-2-3-1, or a classic formation: a famous side's shape with its roles and team instructions, like Keegan's Newcastle.\n\nChange a classic formation's roles or instructions and it becomes custom. Its shape never changes. Each formation and classic side has its own entry below.",
      },
      {
        title: "Best XI",
        text: "Best XI picks your line-up for you: the strongest eleven for your current formation, going by stars. You can change anything it does before the deadline.",
      },
      {
        title: "Roles",
        text: "Every position on the pitch has a role, the keeper's included: what you tell that player to do there, such as Poacher, Target man or Wing-back. The pitch shows each player's role under his name.\n\nTap a role to open the role card. It shows every role for that position, his stars in each, what each one scores more and less for, and what he would have scored under it in his recent matches.\n\nA player you drop into a position starts on the role he has the most stars for.",
      },
      {
        title: "Role points",
        text: "His role adds or takes points for how he does its job, on top of his stat points. Each role has a bonus, built from a few stats, and a cost, one bad action.\n\nHe gets +1 for each bar of the bonus he reaches and -1 for each bar of the cost, up to three each way, so a role moves him by 3 points at most in a match. A cameo's bars count the same as a full match's.\n\nThe player card shows the net and both sides, such as \"Poacher: +1\".",
      },
      {
        title: "Stars",
        text: "Stars rank a player in a role against everyone who can play in the same part of the pitch, on what he would have scored under that role over his recent matches. Five stars is the very best; half a star is the lowest.\n\n\"?\" means he hasn't played enough for us to be sure yet, and \"—\" means a new signing we hold no matches for.\n\nStars are a guide. They never change his points.",
      },
      {
        title: "Role fit and Best role",
        text: "Role fit is his stars for the role he plays now. Best role is the role he has the most stars for.\n\nNeither changes his points: they tell you where he's likely to earn the most.",
      },
      {
        title: "Movement",
        text: "A role that gets forward or drifts has movement: where he goes as if it were a real match, drawn as a dashed arrow on the pitch. Show movement turns the arrows on and off.\n\nMovement is a picture of the role. It never changes his points.",
      },
      {
        title: "Team instructions",
        text: "Team instructions say how your whole team plays: one for attacking and one for defending, such as Get it wide and Press high. Each rewards some stats and costs on others, for every player it covers.\n\nYour formation decides which you can pick: the list is headed Instructions for, then the formation. Change formation and an instruction the new one doesn't allow is swapped out.\n\nInstructions and roles add up: a pressing forward under Press high earns both.",
      },
      {
        title: "Plans",
        text: "A plan saves a formation, every position's role and both team instructions under a name, so you can load it again. It never holds players: load one and your players move into its shape.",
      },
      {
        title: "Auto-subs",
        text: "A player in your XI who plays no minutes is swapped for the first player in your bench order who can play where he was, and he takes that role. If nobody fits, the first who keeps your formation legal comes on in his own position, on his best role.\n\nIf nobody can come on, the position scores nothing. Set your bench order with care.",
      },
      {
        title: "Away mode",
        text: "Away mode sets your line-up while you can't. It keeps your last line-up and, at each deadline, swaps out anyone in your XI who's out for the first bench player who fits. It never signs, drops or trades.\n\nYou or your commissioner can switch it on and off, and you can name the gameweek it ends after. The site switches it on for one gameweek if your line-up breaks the rules at the deadline. While it's on, nobody can trade with you, and the table shows your team as Away.",
      },
    ],
  },
  {
    section: "Matchdays",
    entries: [
      {
        title: "Not final",
        text: "Points marked Not final can still change: a match is still going, its stats aren't all in, or the gameweek's auto-subs aren't settled. They're final once the gameweek's points are settled.",
      },
      {
        title: "Live feed",
        text: "The live feed is a running list of what's happening in the matches your players are in, newest first.",
      },
      {
        title: "Not counting",
        text: "Greyed-out points don't count towards the score, such as a bench player who hasn't come on as an auto-sub.",
      },
      {
        title: "Double gameweeks",
        text: "When a club plays twice in a gameweek, both matches count, or only his better one: your league picks which. See [Rules].",
      },
      {
        title: "Overrides",
        text: "Your commissioner can change a player's points or a team's total for a match in your league, with a reason. You see \"Overridden, was\" and the old figure beside it, and the whole league gets a letter saying what changed and why.",
      },
    ],
  },
  {
    section: "Waivers and trades",
    entries: [
      {
        title: "Released players and bids",
        text: "A player who is dropped is released: nobody can sign him until bids on him settle. Make a bid for him, naming who goes if your squad is full, or pick \"Nobody, I have room\".\n\nRank your bids: if your first doesn't go through, the next is tried. A bid that drops the same player as one above it is off if that one goes through. No money changes hands.",
      },
      {
        title: "Bids settle",
        text: "Bids settle at set times each week, in the league's bid order: the team at the front gets first go. When they settle is your league's call: see [League settings].\n\nThe bid order is the reverse of the table, or Rolling, where a team that signs a player goes to the back.",
      },
      {
        title: "Free agents",
        text: "A player nobody bids for is a free agent once bids settle: first come, first served, until the deadline. Sign him and, if your squad is full, name who goes; both happen at once.",
      },
      {
        title: "Trades and trade review",
        text: "Offer any mix of players and picks to another team. They can accept, turn it down or send a counter-offer.\n\nYour league may let the commissioner stop a trade, or the other managers vote to stop it: see [League settings]. An accepted trade waits In review until that time is up, then goes through.",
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
        text: "Leaders shows who leads a stat over the period you pick, such as the whole season or his last five.",
      },
    ],
  },
  {
    section: "Scoring",
    entries: [
      {
        title: "Stat points",
        text: "Stat points are what a player earns from the site's scoring for what he did: so many for a goal, an assist, a clean sheet, as in FPL. Add his role points and you have his total for the match.\n\nWhich stats count in your league and for how many is set on [Rules].",
      },
      {
        title: "Scoring changes",
        text: "When the site's scoring changes, it's announced a week before it starts, with what changes and why.\n\nThe Rule balance lab in the notes checks each role against real past matches, to show no role scores far more or less than it should.",
      },
    ],
  },
];
