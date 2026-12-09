// A team's manager's display name, under the team's name wherever a team appears, small and muted
// (spec/25 S25.12). A team with no manager shows nothing.

export function ManagerName({ name }: { name: string | null }) {
  return name === null ? null : <span className="block truncate text-data font-normal text-muted">{name}</span>;
}
