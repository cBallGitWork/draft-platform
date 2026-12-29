import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { heldText, holdText } from "../guide/entryTexts";
import { FIRST_GUIDE } from "../guide/firstEntries";
import { entriesOf, sectionsOf } from "../guide/guide";

// The one-off for #4052, #4258 and #4262 (spec/23 S23.12): an entry whose drafted words changed in
// guide/firstEntries.ts after a deployment loaded the Guide gets today's words, as
// migrations/guideFirstEntries leaves an entry already held alone. It changes one only while its
// text is still, word for word, one Claude drafted before, so the admin's edits win and running it
// again changes nothing. Run it once on each deployment, after migrations/guideFirstEntries:
//   npx convex run migrations/guideDraftedWords:bringUpToDate
//   npx convex run --prod migrations/guideDraftedWords:bringUpToDate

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
  { title: "Roles", was: [ROLES_FIRST, `${ROLES_FIRST}\n\nWhether your league plays roles is in its [Rules].`] },
  {
    title: "Stat points",
    was: [
      "Stat points are what a player earns under the site's scoring for what he does: so many for a goal, an assist or a clean sheet, as in Fantasy Premier League. Add his role points for his total in the match.\n\nWhich stats count in your league, and for how many, is on [Rules].",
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
