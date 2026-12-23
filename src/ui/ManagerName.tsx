// A team's manager's display name, under the team's name wherever a team appears, small and muted
// (spec/25 S25.12). A team with no manager shows nothing. On a light head bar, where the muted grey
// doesn't read, it takes the bar's own ink, `onLight`, its normal weight keeping it under the name.
// A long one is cut short on a desk and wraps on a phone, where it would push the table off the edge.

export function ManagerName({ name, onLight = false }: { name: string | null; onLight?: boolean }) {
  if (name === null) return null;
  return <span className={`block wrap-break-word text-data lg:truncate font-normal ${onLight ? "text-ground" : "text-muted"}`}>{name}</span>;
}
