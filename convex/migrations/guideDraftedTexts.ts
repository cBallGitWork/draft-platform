import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { heldText, holdText } from "../guide/entryTexts";
import { FIRST_GUIDE } from "../guide/firstEntries";
import { entriesOf, sectionsOf } from "../guide/guide";

// The one-off for #4052, #4258, #4262, #4467, #5101, #5110 and playing out of position (spec/23 S23.12): an entry whose drafted words changed in
// guide/firstEntries.ts after a deployment loaded the Guide gets today's words, as
// migrations/guideFirstEntries leaves an entry already held alone. It changes one only while its
// text is still, word for word, one Claude drafted before, so the admin's edits win and running it
// again changes nothing. Run it once on each deployment, after migrations/guideFirstEntries:
//   npx convex run migrations/guideDraftedTexts:bringUpToDate
//   npx convex run --prod migrations/guideDraftedTexts:bringUpToDate

/** Roles as first drafted, before its line pointing to the league's Rules (#4051). */
const ROLES_FIRST =
  "Every position on the pitch has a role, the keeper's too. A role is the job you give the player there, such as Poacher, Target man or Wing-back. The pitch shows each player's role under his name.\n\nPress a role to open the role card. It lists every role for that position with his stars in each, what each one scores more and less for, and what he'd have scored in it over his recent matches.\n\nA player you move into a position starts in the role he has the most stars for.";

/** Each entry whose words changed, by its title, with every text it was drafted with before. Today's
 *  is read from the draft, so it isn't here. */
export const DRAFTED_BEFORE: readonly { title: string; was: readonly string[] }[] = [
  {
    title: "Table tie-breaks",
    was: [
      "When teams are level on points, the tie-breaks split them: Points for, Head-to-head and Points against. Your league sets their order. See [Rules].\n\nA change to the order counts from the next gameweek. Places in gameweeks already played stay as they were.",
    ],
  },
  // Roles' last text, and Auto-subs': playing out of position came after (spec/06 `S06.20`, spec/05 `S05.103`).
  {
    title: "Roles",
    was: [
      ROLES_FIRST,
      `${ROLES_FIRST}\n\nWhether your league plays roles is in its [Rules].`,
      "Every position on the pitch has a role, the keeper's too. A role is the job you give the player there, such as Poacher, Target man or Wing-back. The pitch shows each player's role under his name.\n\nPress a player's role, on the pitch or in the list, for a menu of every role in that position with his stars in each. Press one to change his role. More about roles, at the foot of the menu, opens the role card. The card shows what each role scores more and less for, and what he'd have scored in it over his recent matches.\n\nA player you move into a position starts in the role he has the most stars for.\n\nWhether your league plays roles is in its [Rules].",
    ],
  },
  { title: "Auto-subs", was: ["If a player in your XI plays no minutes, the first player in your bench order who can play his position comes on and takes his role. If nobody fits, the first who keeps your formation legal comes on in his own position, in his best role.\n\nIf nobody can come on, that position scores nothing. So your bench order matters."] },
  {
    title: "Stat points",
    was: [
      "Stat points are what a player earns under the site's scoring for what he does: so many for a goal, an assist or a clean sheet, as in Fantasy Premier League. Add his role points for his total in the match.\n\nWhich stats count in your league, and for how many, is on [Rules].",
    ],
  },
  // #5101: the page they send a manager to is called Rules (S23.23).
  { title: "The deadline", was: ["One deadline each gameweek locks every line-up at once: players, formation, roles and team instructions. Every player locks at the same time.\n\nYour league sets when it falls. See [League settings]. Once it has passed it stays put, even if a match is then postponed."] },
  { title: "Bids settle", was: ["Bids settle at set times, in the league's bid order. The team at the front gets first go. Your league sets the times. See [League settings].\n\nYour league picks the bid order. It's the table in reverse, or Rolling, where a team moves to the back once a bid of theirs goes through."] },
  // #4467: a trade is one pick for one pick before the draft, players after it (S04.2, S08.7).
  {
    title: "Trades and trade review",
    was: [
      // #5110: when the 24 hours start, and what a manager can do.
      "Before your draft starts, you can trade one pick for one pick, and nothing else. Once the draft is over, you trade players for players. The other team can accept, turn it down or send a counter-offer.\n\nYour league can let the commissioner stop a trade, or let the other managers vote to stop it. See [Rules]. An accepted trade sits In review until the review period ends, then goes through.",
      "Offer any mix of players and picks to another team. They can accept, turn it down or send a counter-offer.\n\nYour league can let the commissioner stop a trade, or let the other managers vote to stop it. See [League settings]. An accepted trade sits In review until the review period ends, then goes through.",
      "Before your draft starts, you can trade one pick for one pick, and nothing else. Once the draft is over, you trade players for players. The other team can accept, turn it down or send a counter-offer.\n\nYour league can let the commissioner stop a trade, or let the other managers vote to stop it. See [League settings]. An accepted trade sits In review until the review period ends, then goes through.",
    ],
  },
  // #4467: Leaders ranks the league's teams by season total; a period is the Players tab's (spec/19).
  {
    title: "Leaders",
    was: ["Leaders shows who leads a stat over the period you pick, such as the whole season or each player's last five matches."],
  },
  // #4467: a fix to a mistake applies at once to the gameweek under way (S14.39).
  {
    title: "Scoring changes",
    was: [
      "Any change to the site's scoring is announced seven days before it starts, saying what changes and why.\n\nThe Rule balance lab, in each change's notes, tests every role on real past matches. It shows whether any role scores too much or too little.",
    ],
  },
];

/** Gives each entry still on old drafted words today's; returns what it did with each one. */
export const bringUpToDate = internalMutation({
  args: {},
  returns: v.array(
    v.object({
      title: v.string(),
      did: v.union(v.literal("changed"), v.literal("up to date already"), v.literal("left as the admin wrote it"), v.literal("no entry with this title")),
    }),
  ),
  handler: async (ctx) => {
    const held = (await Promise.all((await sectionsOf(ctx)).map(({ _id }) => entriesOf(ctx, _id)))).flat();
    const drafted = FIRST_GUIDE.flatMap(({ entries }) => entries);
    return Promise.all(
      DRAFTED_BEFORE.map(async ({ title, was }) => {
        const now = drafted.find((entry) => entry.title === title)?.text;
        if (now === undefined) throw new Error(`The Guide's draft has no entry titled ${title}.`);
        const entry = held.find((row) => row.title === title);
        if (entry === undefined) return { title, did: "no entry with this title" as const };
        const text = await heldText(ctx, entry._id);
        if (text === now) return { title, did: "up to date already" as const };
        if (text === null || !was.includes(text)) return { title, did: "left as the admin wrote it" as const };
        await holdText(ctx, entry._id, now);
        return { title, did: "changed" as const };
      }),
    );
  },
});
