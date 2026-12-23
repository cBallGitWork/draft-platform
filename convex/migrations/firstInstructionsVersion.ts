import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { HELD_STATS } from "../football/sportmonks/sportmonksPlayerStats";
import type { FirstInstructionKey } from "../lineup/instructions";
import { sameValue } from "../scouting/scoutingPlayers";
import { FIRST_INSTRUCTION_SCORING } from "../scoring/draftedInstructionScoring";
import { latestInForce, withFirstOwnStats } from "./firstRolesVersion";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import { addVersion, checkScoringSet } from "../scoring/siteScoring";
import { setOf } from "../scoring/siteVersions";
import { CLEARANCES, OWN_STAT_PREFIX } from "../scoring/statKeys";

// The one-off that puts the team instructions' first values (draftedInstructionScoring.ts) into the
// site's scoring set (#990; Craig, 9 Nov 2026: "as roles: into the site's set from the next gameweek
// that hasn't begun, no letter, changed by patch after that"), as firstRolesVersion.ts did the
// roles'. It adds a version to the site's set as it stands, its rules and roles untouched, taking
// effect now, so as a fix it never reaches a gameweek already begun (siteVersions.ts). Run it once
// on each deployment, and again when an instruction joins the first values (Keep it tight early
// did, once records held the half-time score): it adds only those the set doesn't score yet, the
// rest as the set holds them, and once it scores every one it does nothing.
//   npx convex run migrations/firstInstructionsVersion:addFirstInstructions
//   npx convex run --prod migrations/firstInstructionsVersion:addFirstInstructions

/** Adds the version, returning its name and the first gameweek it reaches, or null when the site's
 *  set already scores every first instruction. Throws while a patch waits to take effect, as that patch was
 *  made without them and would drop them: run it once the patch has taken effect. */
export const addFirstInstructions = internalMutation({
  args: {},
  returns: v.union(v.null(), v.object({ name: v.string(), fromGameweek: v.number() })),
  handler: async (ctx) => {
    const { history, version } = await latestInForce(ctx, "the instructions");
    const set = setOf(version);
    const scored = new Set((set.instructions ?? []).map(({ instruction }) => instruction));
    const missing = FIRST_INSTRUCTION_SCORING.filter(({ instruction }) => !scored.has(instruction));
    if (missing.length === 0) return null;
    // Failed long balls and crosses are own stats the roles brought in; a set without them gets them.
    const scoring = { ...set, ownStats: withFirstOwnStats(set), instructions: [...(set.instructions ?? []), ...missing] };
    checkScoringSet(scoring);
    const { name, fromGameweek } = await addVersion(ctx, history, { scoring, kind: "fix", takesEffectAt: Date.now() }, null);
    return { name, fromGameweek };
  },
});

// The one-off for #1452: Shoot on sight and Press high were redrawn around the stats Sportmonks
// sends (spec/05 S05.37, S05.42), so the site's set takes their new lines in place of the ones it
// holds, the same way: a fix taking effect now, no letter, everything else as the set holds it. The
// site isn't live (Craig, 12 Nov 2026: "the site isint live yet"), so no gameweek under way is
// protected beyond what a fix already keeps.
// #3457 adds the last two that scored a stat Sportmonks doesn't send: Clear it's clearances become
// every clearance, and Boot it to the big man's headed goals go. Their other values stay as the set
// holds them, and Shoot on sight and Press high are redrawn only while they still score a stat
// that isn't sent, so running it again never undoes a patch made since. The site's set outlives
// the fresh start (spec/20 S20.39), so run it on each deployment after that, once its gameweeks
// are loaded, as they say which gameweek it reaches. A second run changes nothing:
//   npx convex run migrations/firstInstructionsVersion:redrawForSportmonks
//   npx convex run --prod migrations/firstInstructionsVersion:redrawForSportmonks

type InstructionScoring = NonNullable<StoredScoringSet["instructions"]>[number];

/** The instructions #1452 redrew. */
const REDRAWN: readonly FirstInstructionKey[] = ["shootOnSight", "pressHigh"];

/** Scored before #3457, and sent by neither Sportmonks nor us. */
const EFFECTIVE_CLEARANCES = "effective_clearance";
const HEADED_GOALS = "att_hd_goal";

const scoresAnUnsentStat = ({ lines }: InstructionScoring) =>
  lines.some(({ stats }) => stats.some(({ stat }) => !stat.startsWith(OWN_STAT_PREFIX) && !HELD_STATS.has(stat)));

/** The instruction with effective clearances counted as clearances, and headed goals gone, as is a
 *  line that scored nothing else. */
const onSentStats = (held: InstructionScoring): InstructionScoring => ({
  ...held,
  lines: held.lines
    .map((line) => ({
      ...line,
      stats: line.stats.filter(({ stat }) => stat !== HEADED_GOALS).map((part) => (part.stat === EFFECTIVE_CLEARANCES ? { ...part, stat: CLEARANCES } : part)),
    }))
    .filter(({ stats }) => stats.length > 0),
});

/** Moves the set's instructions onto the stats Sportmonks sends, returning the version's name and
 *  first gameweek, or null when nothing it scores needs moving. */
export const redrawForSportmonks = internalMutation({
  args: {},
  returns: v.union(v.null(), v.object({ name: v.string(), fromGameweek: v.number() })),
  handler: async (ctx) => {
    const { history, version } = await latestInForce(ctx, "the redrawn instructions");
    const set = setOf(version);
    const redrawn = (held: InstructionScoring): InstructionScoring =>
      (REDRAWN.some((key) => key === held.instruction) && scoresAnUnsentStat(held) && FIRST_INSTRUCTION_SCORING.find(({ instruction }) => instruction === held.instruction)) ||
      onSentStats(held);
    const held = set.instructions ?? [];
    const instructions = held.map(redrawn);
    if (sameValue(instructions, held)) return null;
    const scoring = { ...set, instructions };
    checkScoringSet(scoring);
    const { name, fromGameweek } = await addVersion(ctx, history, { scoring, kind: "fix", takesEffectAt: Date.now() }, null);
    return { name, fromGameweek };
  },
});
