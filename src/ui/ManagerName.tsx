// A team's manager's display name, under the team's name wherever a team appears, small and muted
// (spec/25 S25.12). A team with no manager shows nothing. On a light head bar, where the muted grey
// doesn't read, it takes the bar's own ink, `onLight`, its normal weight keeping it under the name.

export function ManagerName({ name, onLight = false }: { name: string | null; onLight?: boolean }) {
  if (name === null) return null;
  return <span className={`block truncate text-data font-normal ${onLight ? "text-ground" : "text-muted"}`}>{name}</span>;
}
