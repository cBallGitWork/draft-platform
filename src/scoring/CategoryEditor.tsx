import type { ReactNode } from "react";
import type { SlotPosition } from "../../convex/lineup/pitch";
import { bandWords } from "../../convex/scoring/patchChanges";
import type { Priced } from "../../convex/scoring/priced";
import type { Band } from "../../convex/scoring/scoringSet";
import { Choice } from "../ui/Choice";
import { Panel, PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { TickBox } from "../ui/TickBox";
import {
  keysOf,
  PRICINGS,
  nextBand,
  rulePricing,
  SHAPES,
  valueAt,
  withLimit,
  withLimitAt,
  withMinMinutes,
  withMinMinutesAt,
  withPricing,
  withShape,
  withStack,
  withValue,
  type PerCount,
  type PriceKey,
  type Pricing,
  type Rule,
} from "./editing";
import type { PointsLimit } from "../../convex/scoring/scoringSet";
import { NumberBox } from "../rules/NumberBox";
import { AREA_WORDS } from "../shared/words";
import {
  addBandWords,
  bandFromWords,
  bandsHint,
  bandEarnsWords,
  bandRowWords,
  boxLabel,
  columnWords,
  everyoneWords,
  howItScoresWords,
  limitHint,
  limitWords,
  minutesWords,
  noBandsWords,
  perCountSummary,
  pointsWords,
  pricingLabel,
  pricingWords,
  shapeLabel,
  POSITION_WORDS,
  removeBandLabel,
  removeBandWords,
  removeCategoryWords,
  shapeWords,
  stackWords,
  valuesOnlyWords,
} from "./words";

const SHAPE_CHOICE = "shape";
const PRICING_CHOICE = "pricing";

/** A row's name in the values table. */
function rowWords(key: PriceKey): string {
  if (key === "all") return everyoneWords;
  return key in AREA_WORDS ? AREA_WORDS[key as keyof typeof AREA_WORDS] : POSITION_WORDS[key as keyof typeof POSITION_WORDS];
}

/** The set a rule is compared with: that set's rule for the same category, and its column's head. */
export type Compared = { rule: Rule; head: string };

/** The chosen category (spec/14, The rules editor): the kind of rule, who it is priced for, and
 *  everything past one value behind a tick box, so it opens simple. `onChange` hands up the changed
 *  rule; `onRemove`, where it may be removed, drops it. `valuesOnly`, on Live, says how it scores and
 *  changes its values alone (docs/design/approved/admin-scoring). `compared` shows what each changed
 *  row is in another set. `readOnly`, for everyone but the admin (spec/14, Who owns it), shows the
 *  same with every control disabled and nothing to add or remove. */
export function CategoryEditor({
  name,
  rule,
  readOnly,
  valuesOnly = false,
  compared,
  onChange,
  onRemove,
  children,
}: {
  name: string;
  rule: Rule;
  readOnly: boolean;
  valuesOnly?: boolean;
  compared?: Compared;
  onChange: (rule: Rule) => void;
  onRemove?: () => void;
  children?: ReactNode;
}) {
  const pricing = rulePricing(rule);
  return (
    <Panel title={name}>
      <fieldset disabled={readOnly} className="contents">
        {valuesOnly ? (
          <PanelNote>
            {howItScoresWords(rule.shape, pricing)} {!readOnly && valuesOnlyWords}
          </PanelNote>
        ) : (
          <div className="flex flex-col gap-1 p-3">
            <Choice label={shapeLabel} labelShown={false} name={SHAPE_CHOICE} options={SHAPES} words={shapeWords} chosen={rule.shape} onChoose={(shape) => onChange(withShape(rule, shape))} />
            <Choice label={pricingLabel} labelShown={false} name={PRICING_CHOICE} options={PRICINGS} words={pricingWords} chosen={pricing} onChoose={(to) => onChange(withPricing(rule, to))} />
            {rule.shape === "bands" && (
              <>
                <p className="text-muted">{bandsHint}</p>
                <TickBox checked={rule.stack} onChange={(on) => onChange(withStack(rule, on))}>
                  {stackWords}
                </TickBox>
              </>
            )}
            <TickBox checked={rule.limit !== undefined} onChange={(on) => onChange(withLimit(rule, on))}>
              {limitWords}
            </TickBox>
            {rule.limit !== undefined && <p className="text-muted">{limitHint}</p>}
            <TickBox checked={rule.minMinutes !== undefined} onChange={(on) => onChange(withMinMinutes(rule, on))}>
              {minutesWords}
            </TickBox>
          </div>
        )}
        <ValuesTable rule={rule} pricing={pricing} fixed={readOnly || valuesOnly} plain={valuesOnly} compared={compared} onChange={onChange} />
      </fieldset>
      {!readOnly && onRemove && (
        <div className="px-3 py-1">
          <button type="button" onClick={onRemove} className="link-look min-h-tap font-semibold lg:min-h-bar-control">
            {removeCategoryWords}
          </button>
        </div>
      )}
      {children}
    </Panel>
  );
}

/** One row's value in words: "3", "1 per 3", "1 at 1+, 2 at 60+". */
function rowValueWords(rule: Rule, key: PriceKey): string {
  const value = valueAt(rule.values as Priced<unknown>, key);
  return rule.shape === "perAction" ? pointsWords(value as number) : rule.shape === "perCount" ? perCountSummary(value as PerCount) : bandWords(value as Band[]);
}

/** What a row is in the compared set, or null where it is the same. A set priced more finely has no
 *  one value for the row, so it says how it is priced. */
function comparedWords(compared: Rule, rule: Rule, key: PriceKey): string | null {
  const was = rulePricing(compared);
  if (keysOf(was).length > keysOf(rulePricing(rule)).length) return pricingWords[was];
  const words = rowValueWords(compared, key);
  return words === rowValueWords(rule, key) ? null : words;
}

/** A column of the values table; `stacked`, a cell too wide to sit beside its name on the phone
 *  (a row's bands), goes under it, its words on the left. */
type Column = { head: string; cell: (key: PriceKey, row: string) => ReactNode; stacked?: boolean };

/** A cell of the values table on the desk: figures on the right, bands on the left. */
const valueCell = (stacked = false) => (stacked ? "px-3" : "px-3 lg:text-right");

/** The rule's values, a row for everyone or for each area or position, with a column for each
 *  part it has: its points, its points limit's two ends, and its minutes. On the phone each row
 *  is a block, a box a line under its name, the column's name beside it so the boxes line up;
 *  the head band keeps only the rows' column, and a rule for everyone, with one row, has none.
 *  `fixed` adds and removes no band; `plain` says the limit and minutes as words, not boxes. */
function ValuesTable({ rule, pricing, fixed, plain, compared, onChange }: { rule: Rule; pricing: Pricing; fixed: boolean; plain: boolean; compared?: Compared; onChange: (rule: Rule) => void }) {
  const columns = columnsOf(rule, fixed, plain, compared, onChange);
  const rowHead = pricing === "byPosition" ? columnWords.position : columnWords.area;
  const forEveryone = pricing === "all";
  return (
    <div className="overflow-x-auto lg:px-3">
      <table className="w-full border-collapse max-lg:block lg:w-2/3">
        <thead className={`bg-head text-ground ${forEveryone ? "max-lg:hidden" : "max-lg:block"}`}>
          <tr className="max-lg:block">
            <th scope="col" className="px-3 text-left max-lg:block">
              {forEveryone ? "" : rowHead}
            </th>
            {columns.map((column) => (
              <th key={column.head} scope="col" className={`${valueCell(column.stacked)} text-left max-lg:hidden`}>
                {column.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {keysOf(pricing).map((key) => {
            const row = rowWords(key);
            return (
              <tr key={key} className="border-b border-panel-rule max-lg:flex max-lg:flex-col max-lg:py-1 lg:h-row">
                <th scope="row" className="px-3 text-left font-normal whitespace-nowrap max-lg:py-1 max-lg:font-semibold">
                  <span className="flex min-h-tap items-center lg:min-h-0">{pricing === "byPosition" ? <PositionChip label={key as SlotPosition} /> : row}</span>
                </th>
                {columns.map((column) => (
                  <td key={column.head} className={`${valueCell(column.stacked)} max-lg:flex max-lg:items-center max-lg:gap-2 max-lg:py-1 ${column.stacked ? "max-lg:flex-col max-lg:items-start" : ""}`}>
                    <span aria-hidden className={`flex shrink-0 items-center text-soft lg:hidden ${column.stacked ? "" : "min-h-tap w-value-label"}`}>
                      {column.head}
                    </span>
                    {column.cell(key, row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function columnsOf(rule: Rule, fixed: boolean, plain: boolean, compared: Compared | undefined, onChange: (rule: Rule) => void): Column[] {
  const value = (key: PriceKey) => valueAt(rule.values as Priced<unknown>, key);
  const points: Column[] =
    rule.shape === "perAction"
      ? [{ head: columnWords.points, cell: (key, row) => <NumberBox dense label={boxLabel(columnWords.points, row)} value={value(key) as number} onChange={(points) => onChange(withValue(rule, key, points))} /> }]
      : rule.shape === "perCount"
        ? (["points", "every"] as const).map((part) => ({
            head: columnWords[part],
            cell: (key: PriceKey, row: string) => {
              const each = value(key) as PerCount;
              return <NumberBox dense label={boxLabel(columnWords[part], row)} value={each[part]} onChange={(number) => onChange(withValue(rule, key, { ...each, [part]: number }))} />;
            },
          }))
        : [{ head: columnWords.bands, stacked: true, cell: (key, row) => <Bands row={row} bands={value(key) as Band[]} fixed={fixed} onChange={(bands) => onChange(withValue(rule, key, bands))} /> }];
  const was: Column[] = compared === undefined ? [] : [{ head: compared.head, cell: (key) => <span className="text-soft">{comparedWords(compared.rule, rule, key)}</span> }];
  const limit: Column[] =
    rule.limit === undefined
      ? []
      : (["max", "min"] as const).map((end) => ({
          head: columnWords[end],
          cell: (key: PriceKey, row: string) => {
            const points = valueAt<PointsLimit>(rule.limit!, key)[end];
            if (plain) return points === null ? null : pointsWords(points);
            return <NumberBox dense optional label={boxLabel(columnWords[end], row)} value={points} onChange={(changed) => onChange(withLimitAt(rule, key, end, changed))} />;
          },
        }));
  const minutes: Column[] =
    rule.minMinutes === undefined
      ? []
      : [
          {
            head: columnWords.minutes,
            cell: (key, row) => {
              const after = valueAt(rule.minMinutes!, key);
              return plain ? after : <NumberBox dense label={boxLabel(columnWords.minutes, row)} value={after} onChange={(at) => onChange(withMinMinutesAt(rule, key, at))} />;
            },
          },
        ];
  return [...points, ...was, ...limit, ...minutes];
}

/** One row's bands: each from a number, worth points; a band added starts one past the highest.
 *  `fixed`, no band is added or removed. */
function Bands({ row, bands, fixed, onChange }: { row: string; bands: Band[]; fixed: boolean; onChange: (bands: Band[]) => void }) {
  const setBand = (index: number, band: Band) => onChange(bands.map((each, at) => (at === index ? band : each)));
  return (
    <div className="flex flex-col gap-1">
      {bands.length === 0 && <span className="flex min-h-tap items-center text-muted lg:min-h-0">{noBandsWords}</span>}
      {bands.map((band, index) => {
        const which = bandRowWords(row, index + 1);
        return (
          <span key={index} className="flex flex-wrap items-center gap-2">
            {bandFromWords}
            <NumberBox dense label={boxLabel(bandFromWords, which)} value={band.atLeast} onChange={(atLeast) => setBand(index, { ...band, atLeast })} />
            {bandEarnsWords}
            <NumberBox dense label={boxLabel(columnWords.points, which)} value={band.points} onChange={(points) => setBand(index, { ...band, points })} />
            {!fixed && (
              <button type="button" aria-label={removeBandLabel(which)} onClick={() => onChange(bands.filter((_, at) => at !== index))} className="secondary-action min-w-tap justify-center lg:min-h-0 lg:py-0">
                {removeBandWords}
              </button>
            )}
          </span>
        );
      })}
      {!fixed && (
        <button type="button" onClick={() => onChange([...bands, nextBand(bands)])} className="secondary-action self-start">
          {addBandWords}
        </button>
      )}
    </div>
  );
}
