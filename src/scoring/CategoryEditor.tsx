import type { ReactNode } from "react";
import type { Priced } from "../../convex/scoring/priced";
import type { Band } from "../../convex/scoring/scoringSet";
import { Panel } from "../ui/Panel";
import { Choice } from "../ui/Choice";
import { TickBox } from "../ui/TickBox";
import {
  keysOf,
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
  bandEarnsWords,
  bandRowWords,
  boxLabel,
  byAreaWords,
  byPositionWords,
  columnWords,
  everyoneWords,
  limitHint,
  limitWords,
  minutesWords,
  noBandsWords,
  shapeLabel,
  POSITION_WORDS,
  removeBandLabel,
  removeBandWords,
  removeCategoryWords,
  shapeHints,
  shapeWords,
  stackWords,
} from "./words";

const SHAPE_CHOICE = "shape";

/** A row's name in the values table. */
function rowWords(key: PriceKey): string {
  if (key === "all") return everyoneWords;
  return key in AREA_WORDS ? AREA_WORDS[key as keyof typeof AREA_WORDS] : POSITION_WORDS[key as keyof typeof POSITION_WORDS];
}

/** The chosen category (spec/14, The rules editor): the kind of rule, and everything past one value
 *  behind a tick box, so it opens simple. `onChange` hands up the changed rule; `onRemove`, where
 *  it may be removed, drops it.
 *  `readOnly`, for everyone but the admin (spec/14, Who owns it), shows the same with every control
 *  disabled and nothing to add or remove. */
export function CategoryEditor({
  name,
  rule,
  readOnly,
  onChange,
  onRemove,
}: {
  name: string;
  rule: Rule;
  readOnly: boolean;
  onChange: (rule: Rule) => void;
  onRemove?: () => void;
}) {
  const pricing = rulePricing(rule);
  const pricedBy = (by: Exclude<Pricing, "all">) => (on: boolean) => onChange(withPricing(rule, on ? by : "all"));
  return (
    <Panel title={name}>
      <fieldset disabled={readOnly} className="contents">
        <div className="flex flex-col gap-1 p-3">
          <Choice label={shapeLabel} name={SHAPE_CHOICE} options={SHAPES} words={shapeWords} chosen={rule.shape} onChoose={(shape) => onChange(withShape(rule, shape))} />
          <p className="text-muted">{shapeHints[rule.shape]}</p>
          <TickBox checked={pricing === "byArea"} onChange={pricedBy("byArea")}>
            {byAreaWords}
          </TickBox>
          <TickBox checked={pricing === "byPosition"} onChange={pricedBy("byPosition")}>
            {byPositionWords}
          </TickBox>
          {rule.shape === "bands" && (
            <TickBox checked={rule.stack} onChange={(on) => onChange(withStack(rule, on))}>
              {stackWords}
            </TickBox>
          )}
          <TickBox checked={rule.limit !== undefined} onChange={(on) => onChange(withLimit(rule, on))}>
            {limitWords}
          </TickBox>
          {rule.limit !== undefined && <p className="text-muted">{limitHint}</p>}
          <TickBox checked={rule.minMinutes !== undefined} onChange={(on) => onChange(withMinMinutes(rule, on))}>
            {minutesWords}
          </TickBox>
        </div>
        <ValuesTable rule={rule} pricing={pricing} readOnly={readOnly} onChange={onChange} />
      </fieldset>
      {!readOnly && onRemove && (
        <div className="p-3">
          <button type="button" onClick={onRemove} className="secondary-action">
            {removeCategoryWords}
          </button>
        </div>
      )}
    </Panel>
  );
}

/** A column of the values table; `stacked`, a cell too wide to sit beside its name on the phone
 *  (a row's bands), goes under it. */
type Column = { head: string; cell: (key: PriceKey, row: string) => ReactNode; stacked?: boolean };

/** A head of the values table: the head band as every data table's (ColumnHeads.tsx), lined up
 *  with the cells under it. */
const HEAD_CELL = "px-3 text-left";

/** The rule's values, a row for everyone or for each area or position, with a column for each
 *  part it has: its points, its points limit's two ends, and its minutes. On the phone each row
 *  is a block, a box a line under its name, the column's name beside it so the boxes line up;
 *  the head band keeps only the rows' column, and a rule for everyone, with one row, has none. */
function ValuesTable({ rule, pricing, readOnly, onChange }: { rule: Rule; pricing: Pricing; readOnly: boolean; onChange: (rule: Rule) => void }) {
  const columns = columnsOf(rule, readOnly, onChange);
  const rowHead = pricing === "byPosition" ? columnWords.position : columnWords.area;
  const forEveryone = pricing === "all";
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse max-lg:block">
        <thead className={`bg-head text-ground ${forEveryone ? "max-lg:hidden" : "max-lg:block"}`}>
          <tr className="max-lg:block">
            <th scope="col" className={`${HEAD_CELL} max-lg:block`}>
              {forEveryone ? "" : rowHead}
            </th>
            {columns.map((column) => (
              <th key={column.head} scope="col" className={`${HEAD_CELL} max-lg:hidden`}>
                {column.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {keysOf(pricing).map((key) => {
            const row = rowWords(key);
            return (
              <tr key={key} className="border-b border-panel-rule align-top max-lg:flex max-lg:flex-col max-lg:py-1">
                <th scope="row" className="px-3 py-1 text-left font-normal whitespace-nowrap max-lg:font-semibold">
                  <span className="flex min-h-tap items-center">{row}</span>
                </th>
                {columns.map((column) => (
                  <td key={column.head} className={`px-3 py-1 max-lg:flex max-lg:items-start max-lg:gap-2 ${column.stacked ? "max-lg:flex-col" : ""}`}>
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

function columnsOf(rule: Rule, readOnly: boolean, onChange: (rule: Rule) => void): Column[] {
  const value = (key: PriceKey) => valueAt(rule.values as Priced<unknown>, key);
  const points: Column[] =
    rule.shape === "perAction"
      ? [{ head: columnWords.points, cell: (key, row) => <NumberBox label={boxLabel(columnWords.points, row)} value={value(key) as number} onChange={(points) => onChange(withValue(rule, key, points))} /> }]
      : rule.shape === "perCount"
        ? (["points", "every"] as const).map((part) => ({
            head: columnWords[part],
            cell: (key: PriceKey, row: string) => {
              const each = value(key) as PerCount;
              return <NumberBox label={boxLabel(columnWords[part], row)} value={each[part]} onChange={(number) => onChange(withValue(rule, key, { ...each, [part]: number }))} />;
            },
          }))
        : [{ head: columnWords.bands, stacked: true, cell: (key, row) => <Bands row={row} bands={value(key) as Band[]} readOnly={readOnly} onChange={(bands) => onChange(withValue(rule, key, bands))} /> }];
  const limit: Column[] =
    rule.limit === undefined
      ? []
      : (["max", "min"] as const).map((end) => ({
          head: columnWords[end],
          cell: (key: PriceKey, row: string) => (
            <NumberBox
              optional
              label={boxLabel(columnWords[end], row)}
              value={valueAt<PointsLimit>(rule.limit!, key)[end]}
              onChange={(points) => onChange(withLimitAt(rule, key, end, points))}
            />
          ),
        }));
  const minutes: Column[] =
    rule.minMinutes === undefined
      ? []
      : [
          {
            head: columnWords.minutes,
            cell: (key, row) => (
              <NumberBox label={boxLabel(columnWords.minutes, row)} value={valueAt(rule.minMinutes!, key)} onChange={(at) => onChange(withMinMinutesAt(rule, key, at))} />
            ),
          },
        ];
  return [...points, ...limit, ...minutes];
}

/** One row's bands: each from a number, worth points; a band added starts one past the highest.
 *  Read only, no band is added or removed. */
function Bands({ row, bands, readOnly, onChange }: { row: string; bands: Band[]; readOnly: boolean; onChange: (bands: Band[]) => void }) {
  const setBand = (index: number, band: Band) => onChange(bands.map((each, at) => (at === index ? band : each)));
  return (
    <div className="flex flex-col gap-1">
      {bands.length === 0 && <span className="flex min-h-tap items-center text-muted">{noBandsWords}</span>}
      {bands.map((band, index) => {
        const which = bandRowWords(row, index + 1);
        return (
          <span key={index} className="flex flex-wrap items-center gap-2">
            {bandFromWords}
            <NumberBox label={boxLabel(bandFromWords, which)} value={band.atLeast} onChange={(atLeast) => setBand(index, { ...band, atLeast })} />
            {bandEarnsWords}
            <NumberBox label={boxLabel(columnWords.points, which)} value={band.points} onChange={(points) => setBand(index, { ...band, points })} />
            {!readOnly && (
              <button type="button" aria-label={removeBandLabel(which)} onClick={() => onChange(bands.filter((_, at) => at !== index))} className="secondary-action min-w-tap justify-center">
                {removeBandWords}
              </button>
            )}
          </span>
        );
      })}
      {!readOnly && (
        <button type="button" onClick={() => onChange([...bands, nextBand(bands)])} className="secondary-action self-start">
          {addBandWords}
        </button>
      )}
    </div>
  );
}
