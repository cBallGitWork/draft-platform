import type { RoleCard } from "../../../../convex/lineup/roleCardShape";
import type { RoleSeason, SeasonFigure } from "../../../../convex/lineup/roleSeasonFigures";
import { perNinetyWords, ROLE_COLUMNS, seasonHeads, seasonPlaceWords, seasonRankHead } from "./words";

/** His season for what the role rewards and punishes, per 90 and ranked (spec/05 `S05.87`; the
 *  approved role card). `season` is undefined while it loads; until it has the role's figures, its
 *  stats are listed with none. */
export function RoleSeasonTable({ role, season }: { role: RoleCard["roles"][number]; season: RoleSeason | undefined }) {
  const his = season?.roles.find((each) => each.role === role.key);
  const none = (names: readonly string[]): SeasonFigure[] => names.map((name) => ({ name, perNinety: null, place: null }));
  return (
    <div className="min-w-0 flex-1">
      <table aria-label={seasonHeads.season} className="w-full border-collapse">
        <thead>
          <tr className="bg-head text-ground">
            <th scope="col" className="px-2 text-left">{seasonHeads.season}</th>
            <th scope="col" className="px-2 text-right">{seasonHeads.perNinety}</th>
            <th scope="col" className="px-2 text-right">{seasonRankHead(season?.of)}</th>
          </tr>
        </thead>
        <Side head={ROLE_COLUMNS.rewards} figures={his?.rewards ?? none(role.rewards)} />
        <Side head={ROLE_COLUMNS.punishes} figures={his?.punishes ?? none(role.punishes)} />
      </table>
    </div>
  );
}

function Side({ head, figures }: { head: string; figures: readonly SeasonFigure[] }) {
  return (
    <tbody>
      <tr className="lg:h-row">
        <th scope="rowgroup" colSpan={3} className="px-2 text-left font-normal text-muted">
          {head}
        </th>
      </tr>
      {figures.map(({ name, perNinety, place }) => (
        <tr key={name} className="border-t border-panel-rule lg:h-row">
          <th scope="row" className="px-2 text-left font-normal">{name}</th>
          <td className={`px-2 text-right ${perNinety === null ? "text-muted" : "font-bold text-figure"}`}>{perNinetyWords(perNinety)}</td>
          <td className={`px-2 text-right ${place === null ? "text-muted" : ""}`}>{seasonPlaceWords(place)}</td>
        </tr>
      ))}
    </tbody>
  );
}
