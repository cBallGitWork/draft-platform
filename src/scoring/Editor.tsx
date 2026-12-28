import { useState, type ReactNode } from "react";
import { categoryName } from "../../convex/scoring/categories";
import { scoringChanges } from "../../convex/scoring/patchChanges";
import type { Priced } from "../../convex/scoring/priced";
import type { OwnStat } from "../../convex/scoring/scoringSet";
import { keyedByCount } from "../../convex/shared/groupedBy";
import { sortedJson } from "../../convex/shared/sortedJson";
import { BoxRefusalContext, holdsBlank } from "../rules/blank";
import { useRulesEdits, type RulesView } from "../rules/rulesEdits";
import { SaveBar } from "../rules/SaveBar";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import type { Asked } from "../ui/ConfirmButton";
import { NextGlyph } from "../ui/MoreLink";
import { Panel, PanelNote } from "../ui/Panel";
import { OFFERED_STATS } from "../shared/offeredStats";
import { StatOptions } from "../ui/StatBox";
import { CategoryEditor } from "./CategoryEditor";
import { firstBlankRule, newRule, rulePricing, valueAt, withOwnStat, type OwnStatMade, type PerCount, type Rule, type Scoring } from "./editing";
import { OwnStatMaker } from "./OwnStatMaker";
import {
  addCategoryLabel,
  addWords,
  allScoredWords,
  bandsWords,
  blankBoxWords,
  categoriesLabel,
  changeMarks,
  makeOwnStatWords,
  perCountSummary,
  pointsWords,
  pricingWords,
  savedWords,
} from "./words";

const ADD_CATEGORY_ID = "category-to-add";

/** What the columns beside the editor read of it: the set as edited, whether it is edited since it
 *  was read, and an edit of it. */
export type Edited = { draft: Scoring; edited: boolean; edit: (part: Scoring) => void };
type Bar = { savedWords: (saved: number) => string | null; saveLabel?: string; appliesFrom?: boolean; asked?: Asked };

/** What changed from `before` to `after`, a line each; nothing while a box is left without a number. */
export const changesBetween = (before: Scoring, after: Scoring) => (holdsBlank(after) ? [] : scoringChanges(before, after));

/** The categories, the one chosen, `aside` in a column beside them and `below` under
 *  them all (docs/design/approved/admin-scoring).
 *  The bar under the chosen one saves the set with `save` (rulesEdits.ts says how the draft follows
 *  the latest set, and what a save over someone else's does), `bar` its words. `valuesOnly`, for a
 *  fix, changes values alone: how a category scores, and which there are, change only by a patch
 *  (spec/14 `S14.34`). `compared` is the set each change is shown against, under its column's `head`,
 *  and `marked` marks the categories it doesn't have or has differently. `readOnly` disables it all,
 *  said in place of the bar. A save refused for a box left without a number opens the category it
 *  names, and says so beside the box, the cursor in it. */
export function Editor<Rev>({
  view,
  save,
  readOnly,
  valuesOnly = false,
  compared,
  bar = { savedWords },
  aside,
  below,
}: {
  view: RulesView<Scoring, Rev>;
  save: (part: Scoring, revision: Rev) => Promise<number | string>;
  readOnly?: ReactNode;
  valuesOnly?: boolean;
  compared?: { set: Scoring; head: string; marked: boolean };
  bar?: Bar;
  aside?: (edited: Edited) => ReactNode;
  below?: (edited: Edited) => ReactNode;
}) {
  const [picked, pick] = useState(0);
  const [making, setMaking] = useState(false);
  function choose(index: number) {
    pick(index);
    setMaking(false);
  }
  const rulesEdits = useRulesEdits(view, save, blankBoxRefusal, (refusedSet) => choose(firstBlankRule(refusedSet)));
  const { draft, edit } = rulesEdits;
  const edited = !rulesEdits.unchanged;
  const nameOf = (stat: string) => categoryName(stat, draft.ownStats);
  // The last, once removing or discarding leaves fewer than the one picked.
  const chosen = Math.max(0, Math.min(picked, draft.rules.length - 1));
  const rule = draft.rules[chosen] as Rule | undefined;
  const locked = readOnly !== undefined;
  const comparedRules = compared && comparedWith(compared.set, draft);
  const comparedRule = comparedRules?.[chosen];

  const setRule = (index: number, changed: Rule) => edit({ ...draft, rules: draft.rules.map((each, at) => (at === index ? changed : each)) });
  function remove(index: number) {
    edit({ ...draft, rules: draft.rules.filter((_, at) => at !== index) });
  }
  function add(stat: string) {
    edit({ ...draft, rules: [...draft.rules, newRule(stat)] });
    choose(draft.rules.length);
  }
  function make(made: OwnStatMade) {
    edit(withOwnStat(draft, made));
    choose(draft.rules.length);
  }

  return (
    <>
      <div ref={rulesEdits.area} className="flex flex-col gap-2 lg:flex-row lg:items-start">
        <Panel title={categoriesLabel} aside={<span className="text-soft">{draft.rules.length}</span>} className="lg:shrink-0 lg:basis-categories">
          <ul aria-label={categoriesLabel}>
            {draft.rules.map((each, index) => (
              <li key={index} className="border-b border-panel-rule">
                <button
                  type="button"
                  aria-current={(index === chosen && !making) || undefined}
                  onClick={() => choose(index)}
                  className="flex min-h-tap w-full items-center gap-2 px-3 text-left font-semibold hover:bg-stepper aria-current:bg-row-picked aria-current:shadow-current-edge lg:min-h-row"
                >
                  <span className="grow">{nameOf(each.stat)}</span>
                  {compared?.marked && <ChangeMark rule={each} live={comparedRules?.[index]} />}
                  <Summary rule={each} />
                </button>
              </li>
            ))}
          </ul>
          {!locked && !valuesOnly && (
            <>
              <AddCategory ruled={draft.rules.map((each) => each.stat)} ownStats={draft.ownStats ?? []} onAdd={add} />
              <button type="button" onClick={() => setMaking(true)} className="link-look mx-3 mb-2 flex min-h-tap items-center gap-1 font-semibold lg:min-h-bar-control">
                {makeOwnStatWords}
                <NextGlyph />
              </button>
            </>
          )}
        </Panel>
        {making ? (
          <OwnStatMaker ownStats={draft.ownStats} onMake={make} onDiscard={() => setMaking(false)} />
        ) : (
          <div className="flex min-w-0 grow flex-col">
            {rule && (
              <BoxRefusalContext value={rulesEdits.boxRefusal}>
                <CategoryEditor
                  key={chosen}
                  name={nameOf(rule.stat)}
                  rule={rule}
                  readOnly={locked}
                  valuesOnly={valuesOnly}
                  compared={compared && comparedRule && { rule: comparedRule, head: compared.head }}
                  onChange={(changed) => setRule(chosen, changed)}
                  onRemove={valuesOnly ? undefined : () => remove(chosen)}
                />
              </BoxRefusalContext>
            )}
            <div className="border-t border-panel-rule bg-panel">
              {locked ? (
                readOnly
              ) : (
                <>
                  {valuesOnly && edited && <Changes lines={changesBetween(view.part, draft)} />}
                  <SaveBar draft={rulesEdits} {...bar} />
                </>
              )}
            </div>
          </div>
        )}
        {aside && <div className="flex flex-col gap-2 lg:shrink-0 lg:basis-scoring-aside">{aside({ draft, edited, edit })}</div>}
      </div>
      {below?.({ draft, edited, edit })}
    </>
  );
}

/** What changed, a line each: what it is, then its change at the far end ("Assists: 3 → 4"). */
export function Changes({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul>
      {lines.map((line) => {
        const nameEnds = line.indexOf(": ") + 1;
        return (
          <li key={line} className="flex min-h-row items-center gap-3 border-b border-panel-rule px-3">
            <span className="text-soft">{line.slice(0, nameEnds)}</span> <span className="ml-auto text-right">{line.slice(nameEnds).trimStart()}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Each of the draft's categories as `set` has it, undefined where it doesn't; a second rule for one
 *  category is told apart by its count, as the changes tell it (patchChanges.ts). */
function comparedWith(set: Scoring, draft: Scoring): (Rule | undefined)[] {
  const held = keyedByCount(set.rules, (rule) => rule.stat);
  return [...keyedByCount(draft.rules, (rule) => rule.stat).keys()].map((key) => held.get(key));
}

/** A category new to the live set, or scored differently from it, as a square chip. */
function ChangeMark({ rule, live }: { rule: Rule; live: Rule | undefined }) {
  if (live !== undefined && sortedJson(live) === sortedJson(rule)) return null;
  return <span className="bg-event px-1 text-ground">{live === undefined ? changeMarks.new : changeMarks.changed}</span>;
}

/** Why a set holding a box left without a number isn't sent: the server would refuse it as data
 *  of the wrong shape, never with a reason the commissioner can act on. */
function blankBoxRefusal(scoring: Scoring): string | null {
  const blank = firstBlankRule(scoring);
  return blank === -1 ? null : blankBoxWords(categoryName(scoring.rules[blank].stat, scoring.ownStats));
}

/** A category's values beside its name: the number when there's one for all, else how it's set. */
function Summary({ rule }: { rule: Rule }) {
  const pricing = rulePricing(rule);
  if (pricing !== "all") return <span className="text-derived">{pricingWords[pricing]}</span>;
  if (rule.shape === "bands") return <span className="text-derived">{bandsWords}</span>;
  const value = valueAt(rule.values as Priced<unknown>, "all");
  const words = rule.shape === "perAction" ? pointsWords(value as number) : perCountSummary(value as PerCount);
  return <span className="text-figure">{words}</span>;
}

/** Adding a category: any stat offered, or own stat, the set doesn't score yet, by name. An own
 *  stat whose category was removed stays in the set, so it is offered here again. */
function AddCategory({ ruled, ownStats, onAdd }: { ruled: readonly string[]; ownStats: readonly OwnStat[]; onAdd: (stat: string) => void }) {
  const choices = [...OFFERED_STATS, ...ownStats].filter((entry) => !ruled.includes(entry.stat)).toSorted((one, other) => one.name.localeCompare(other.name));
  const [stat, pick] = useChoiceAmong(choices.map((entry) => entry.stat));
  if (stat === undefined) return <PanelNote>{allScoredWords}</PanelNote>;
  return (
    <div className="flex flex-wrap items-center gap-2 p-3">
      <label htmlFor={ADD_CATEGORY_ID} className="sr-only">
        {addCategoryLabel}
      </label>
      <select id={ADD_CATEGORY_ID} value={stat} onChange={(event) => pick(event.target.value)} className="text-box min-w-0 grow">
        <StatOptions stats={choices} />
      </select>
      <button
        type="button"
        onClick={() => onAdd(stat)}
        className="secondary-action"
      >
        {addWords}
      </button>
    </div>
  );
}
