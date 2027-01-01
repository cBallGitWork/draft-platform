import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CloseButton, Loading } from "../../../ui/Panel";
import { Placeholder } from "../../../ui/Placeholder";
import type { ClassicFormation } from "../../../../convex/lineup/classicFormations";
import { keptOrSwitched, SIDES, type Instruction, type InstructionPair } from "../../../../convex/lineup/instructions";
import { presetNameOf } from "../../../../convex/lineup/presets";
import { describedWith, type HeldDescription } from "../../../../convex/guide/formationEntries";
import { classicFormationInUse, onClassicFormation } from "../classicFormationLineup";
import type { EditedLineup, ReshapeRules, PresetShape as Shape, RatingsOf } from "../lineupEdits";
import { backGroups } from "./formationGroups";
import { backLineOf } from "../../../../convex/lineup/presets";
import { FormationPreview } from "./FormationPreview";
import { FormationTile } from "./FormationTile";
import {
  applyWords,
  backGroupWords,
  cancelWords,
  CLASSIC_FORMATIONS,
  classicFormationAppliesWords,
  classicFormationsLine,
  classicFormationTitleWords,
  closeWindowLabel,
  FORMATIONS_HEAD,
  groupsLabel,
  inUseNowWords,
  MODERN,
  modernPlaceholder,
  sampleTextWords,
  toComeWords,
  WINDOW_TITLE,
  YOUR_PRESETS,
  yourPresetsLine,
  yourPresetWords,
  appliesPlanWords,
  plansLoadingWords,
} from "./words";
import { PlansGroup } from "./PlansGroup";
import { loadedPlan, presetOfPlan, type Plan } from "../savedPlans";

// The formation window (the approved formation window, opened by the Tactics tab's All
// formations): the groups on the left, the group's tiles in the middle, the picked one's preview on
// the right, and Use this or Cancel. Opened in place over the pitch, as a disclosure (Craig,
// 2 Nov 2026, #1024: "Keep both as built"), its height on the desk fixed so Cancel and Use this sit
// inside a 1440 by 900 window, a long group's tiles scrolling within it. Your presets are the
// manager's saved plans (spec/05, Saved plans; #992), and the classic formations the league's (#991).
// The modern sides wait on data not held yet, so they show as a placeholder (plate.md, Marks).

/** The window's groups: the manager's presets, the league's formations by back line, the classic
 *  formations and the modern sides. */
type GroupKey = "presets" | number | "classicFormations" | "modern";

export function FormationWindow({
  presets,
  classicFormations,
  inUse,
  draft,
  lineupIn,
  rules,
  ratingsOf,
  onUse,
  onUseClassicFormation,
  onClose,
  plans: plansRead,
  planInUse,
  heldDescriptions,
  instructions,
  inForce,
  saving = false,
  onLoadPlan,
  onSavePlan,
  onDeletePlan,
}: {
  presets: readonly Shape[];
  classicFormations: readonly ClassicFormation[];
  /** The formation in use, by name: a classic formation's, marked custom once changed
   *  (classicFormationLineup.ts). */
  inUse: string | null;
  draft: EditedLineup;
  /** The lineup Use this leaves on one of the league's formations, which its preview shows (spec/05 `S05.81`). */
  lineupIn(shape: Shape): EditedLineup;
  rules: ReshapeRules;
  ratingsOf: RatingsOf;
  onUse(name: string): void;
  onUseClassicFormation(name: string): void;
  onClose(): void;
  /** The manager's saved plans (spec/05, Saved plans), undefined while they load, and the one last
   *  loaded, if the pitch still stands in its formation. */
  plans: readonly Plan[] | undefined;
  planInUse: string | null;
  /** The admin's edits to the formation descriptions (S05.61, S23.7), undefined while they load:
   *  until then each shows Claude's. */
  heldDescriptions: readonly HeldDescription[] | undefined;
  /** The league's team instructions, and the two in force. */
  instructions: readonly Instruction[];
  inForce: InstructionPair;
  /** Opened by the formations list's Save preset…: on Your presets, its form open. */
  saving?: boolean;
  onLoadPlan(name: string): void;
  onSavePlan(name: string): Promise<string | null>;
  onDeletePlan(name: string): Promise<string | null>;
}) {
  const titleId = useId();
  // Opened over the pitch, it scrolls into view whole, Cancel and Use this with it.
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    section.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const groups = backGroups(presets);
  // On a classic formation, it opens on the Classic formations with that one picked; else on the
  // preset in use's group.
  const onAClassicFormation = classicFormationInUse(draft, classicFormations);
  const opening = groups.find(({ shapes }) => shapes.some(({ name }) => name === inUse)) ?? groups[0];
  const [group, setGroup] = useState<GroupKey>(saving ? "presets" : onAClassicFormation !== undefined ? "classicFormations" : (opening?.back ?? "presets"));
  const [picked, setPicked] = useState<string | null>(saving ? planInUse : (onAClassicFormation?.name ?? inUse ?? opening?.shapes[0]?.name ?? null));
  const shapes = groups.find(({ back }) => back === group)?.shapes ?? [];
  const classicFormation = group === "classicFormations" ? classicFormations.find(({ name }) => name === picked) : undefined;
  /** The preset a classic formation stands in, as its tag says (Craig, 6 Nov 2026: "Yes, one of
   *  ours"). */
  const tagOf = (each: ClassicFormation) => presetNameOf(each.cells, presets) ?? "";
  const describe = describedWith(heldDescriptions ?? []);
  // While the plans load, Your presets says so rather than offering Save preset…, which would replace
  // a plan by the same name without asking.
  const plans = plansRead ?? [];
  const listed = plans.map((plan) => ({ plan, formation: presetOfPlan(plan, presets)?.name }));
  const plan = group === "presets" ? plans.find(({ name }) => name === picked) : undefined;
  const loaded = plan === undefined ? null : loadedPlan(draft, plan, presets, rules, ratingsOf);
  const shape = typeof group === "number" ? (presets.find(({ name }) => name === picked) ?? null) : null;
  /** The lineup Use this leaves on the formation picked. */
  const after = shape === null ? null : lineupIn(shape);
  /** What the team would play on in `cells`, as Use this leaves it (spec/05; #990). */
  const playedOn = (cells: Shape["cells"], pair: InstructionPair = inForce) => {
    const kept = keptOrSwitched(pair, cells, presets, instructions).pair;
    return SIDES.flatMap((side) => instructions.find(({ key }) => key === kept[side])?.name ?? []);
  };
  const usable = shape !== null || classicFormation !== undefined || loaded !== null;
  /** A group opened: a back line's first formation picked, the first classic formation, or Your
   *  presets' first plan, unless the one picked is in it. */
  const open = (key: GroupKey) => {
    setGroup(key);
    const grouped = key === "presets" ? plans : key === "classicFormations" ? classicFormations : (groups.find(({ back }) => back === key)?.shapes ?? []);
    if (grouped.length > 0 && !grouped.some(({ name }) => name === picked)) setPicked(grouped[0].name);
  };
  const use = () => {
    if (shape !== null) onUse(shape.name);
    else if (classicFormation !== undefined) onUseClassicFormation(classicFormation.name);
    else if (plan !== undefined && loaded !== null) onLoadPlan(plan.name);
  };
  return (
    <section ref={section} aria-labelledby={titleId} className="flex flex-col bg-panel lg:h-formation-window">
      <div className="flex items-center gap-3 bg-plate py-1 pl-4 shadow-bevel-plate">
        <h2 id={titleId} className="text-lead font-bold">
          {WINDOW_TITLE}
        </h2>
        {inUse !== null && (
          <span>
            <span className="text-soft">{inUseNowWords}</span> <span className="font-bold text-derived">{inUse}</span>
          </span>
        )}
        <CloseButton label={closeWindowLabel} close={onClose} className="ml-auto flex items-center justify-center text-lead font-bold" />
      </div>
      <div className="grid min-h-0 flex-1 gap-2 p-2 lg:grid-cols-formation-window">
        <nav aria-label={groupsLabel} className="flex flex-col">
          <GroupButton current={group === "presets"} onClick={() => open("presets")} name={YOUR_PRESETS} count={plans.length} />
          <span className="px-3 pt-2 font-semibold text-muted">{FORMATIONS_HEAD}</span>
          {groups.map(({ back, shapes: grouped }) => (
            <GroupButton key={back} current={group === back} onClick={() => open(back)} name={backGroupWords(back)} count={grouped.length} indented />
          ))}
          <GroupButton current={group === "classicFormations"} onClick={() => open("classicFormations")} name={CLASSIC_FORMATIONS} count={classicFormations.length} />
          <GroupButton current={group === "modern"} onClick={() => open("modern")} name={MODERN} count={toComeWords} />
        </nav>
        <div className="flex min-h-0 min-w-0 flex-col">
          {group === "presets" ? (
            <Group head={YOUR_PRESETS} line={yourPresetsLine} picking>
              {plansRead === undefined ? (
                <Loading className="col-span-2">{plansLoadingWords}</Loading>
              ) : (
                <PlansGroup plans={listed} picked={picked} inUse={planInUse} saving={saving} onPick={setPicked} onSave={onSavePlan} onDelete={onDeletePlan} />
              )}
            </Group>
          ) : group === "classicFormations" ? (
            <Group head={CLASSIC_FORMATIONS} line={classicFormationsLine} mark={sampleTextWords} picking>
              {classicFormations.map((each) => (
                <FormationTile
                  key={each.name}
                  shape={each}
                  tag={tagOf(each)}
                  subtitle={each.subtitle}
                  description={describe.classic(each)}
                  checked={each.name === picked}
                  inUse={each.name === draft.classicFormation}
                  onPick={() => setPicked(each.name)}
                />
              ))}
            </Group>
          ) : group === "modern" ? (
            <Group head={MODERN}>
              <Placeholder label={modernPlaceholder} className="h-formation-tile" />
            </Group>
          ) : (
            <Group head={backGroupWords(group)} picking>
              {shapes.map((each) => (
                <FormationTile key={each.name} shape={each} description={describe.preset(each.name)} checked={each.name === picked} inUse={each.name === inUse} onPick={() => setPicked(each.name)} />
              ))}
            </Group>
          )}
        </div>
        <div className="flex min-w-0 flex-col">
          {shape !== null && after !== null && (
            <FormationPreview
              shape={shape}
              draft={draft}
              rules={rules}
              ratingsOf={ratingsOf}
              after={after}
              description={describe.preset(shape.name)}
              instructions={playedOn(shape.cells, after.instructions)}
              backLine={backLineOf(shape.cells, presets)}
            />
          )}
          {classicFormation !== undefined && (
            <FormationPreview
              shape={classicFormation}
              draft={draft}
              rules={rules}
              ratingsOf={ratingsOf}
              after={onClassicFormation(draft, classicFormation, rules, ratingsOf)}
              subtitle={classicFormationTitleWords(classicFormation.subtitle, tagOf(classicFormation))}
              description={describe.classic(classicFormation)}
              applies={classicFormationAppliesWords(tagOf(classicFormation))}
              instructions={playedOn(classicFormation.cells, classicFormation.instructions)}
              backLine={backLineOf(classicFormation.cells, presets)}
            />
          )}
          {plan !== undefined && loaded !== null && (
            <FormationPreview
              shape={{ name: plan.name, cells: plan.slots }}
              draft={draft}
              rules={rules}
              ratingsOf={ratingsOf}
              after={loaded.lineup}
              subtitle={yourPresetWords(loaded.preset.name)}
              applies={appliesPlanWords(loaded.preset.name, plan.instructions !== undefined)}
              instructions={playedOn(loaded.preset.cells, plan.instructions)}
              backLine={backLineOf(loaded.preset.cells, presets)}
            />
          )}
          <div className="mt-auto flex justify-end gap-2 border-t border-panel-rule p-2">
            <button type="button" onClick={onClose} className="secondary-action">
              {cancelWords}
            </button>
            <button type="button" disabled={!usable} onClick={use} className={usable ? "action" : "action-idle"}>
              {applyWords}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function GroupButton({ name, count, current, indented = false, onClick }: { name: string; count?: number | string; current: boolean; indented?: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      aria-current={current || undefined}
      onClick={onClick}
      className={`flex min-h-tap items-center justify-between gap-2 border-b border-panel-rule pr-3 text-left text-lead aria-current:bg-ground aria-current:font-bold aria-current:shadow-current-edge ${indented ? "pl-6" : "pl-3"}`}
    >
      <span>{name}</span>
      {count !== undefined && <span className="text-data font-normal text-muted">{count}</span>}
    </button>
  );
}

/** A group's heading, its title, its line and its mark saying what in it is sample, over its tiles,
 *  two a row; `picking` makes them the radio group a formation is picked from. */
function Group({ head, line, mark, picking = false, children }: { head: string; line?: string; mark?: string; picking?: boolean; children: ReactNode }) {
  return (
    <>
      <h3 className="flex items-baseline gap-2 border-b border-panel-rule px-3 py-1">
        <span className="text-lead font-bold">{head}</span>
        {line !== undefined && <span className="text-soft">{line}</span>}
        {mark !== undefined && <span className="ml-auto border border-dashed border-soft px-1">{mark}</span>}
      </h3>
      <div
        role={picking ? "radiogroup" : undefined}
        aria-label={picking ? head : undefined}
        className="grid min-h-0 auto-rows-max grid-cols-2 content-start gap-1 overflow-y-auto p-1"
      >
        {children}
      </div>
    </>
  );
}
