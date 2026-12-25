// Types for e2e.mjs, so playwright.e2e.config.ts and tests/e2e/ typecheck their import.
export const E2E_ENV: { appPort: string; fakeWorld: string; seed: string };
export const DRAFT_WAIT_MS: number;
export function convex(args: string[], input?: string): Promise<string>;
export function draftedLeague(): Promise<{ leagueId: string; leagueName: string; commissioner: string; managers: string[] }>;
export function serverSettings(options: { fakeUrl: string; siteUrl: string; keys: Record<string, string> }): Record<string, string>;
