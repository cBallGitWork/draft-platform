// What looks like a secret (Forge kit; Spark, forge#93). Cortana hides these in everything it prints
// or logs, and the sightings check refuses a row holding one, so a key never reaches a hunter, a log
// or the Library. A false alarm costs a rewrite of one line; a missed key costs a rotation.

/** Each pattern finds one kind of secret; the first group, when there is one, is the part kept. */
const PATTERNS = [
  // A Convex deploy key: `prod:` or `dev:` or `preview:`, a deployment, a bar, then the key.
  /\b(?:prod|dev|preview|project):[\w-]+\|[\w=+/-]{16,}/g,
  // A JSON Web Token: three dot-joined base64 parts, the first opening `eyJ`.
  /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g,
  // A bearer header's token.
  /\b(Bearer\s+)[\w.~+/=-]{12,}/gi,
  // Vendor keys with a known prefix: Anthropic, OpenAI, Resend, GitHub, Stripe, Slack.
  /\b(?:sk-ant-|sk-|re_|gh[pousr]_|github_pat_|sk_live_|rk_live_|xox[abpr]-)[\w-]{16,}/g,
  // A value named as a secret: `"token": "..."`, `secret=...`, `password: ...`.
  /((?:secret|token|password|api[_-]?key|private[_-]?key|authorization)["']?\s*[:=]\s*["']?)[^\s"',}]{8,}/gi,
  // A long unbroken run mixing capitals, small letters and digits, as random keys do. Paths (a `/`),
  // slugs (no capitals), Convex ids (32 small letters and digits) and commit hashes don't.
  /\b(?=[\w+-]*\d)(?=[\w+-]*[A-Z])(?=[\w+-]*[a-z])[\w+-]{40,}={0,2}/g,
];

export const HIDDEN = "[hidden]";

/** `text` with every secret-looking part replaced by HIDDEN; a named value keeps its name. */
export function hideSecrets(text) {
  return PATTERNS.reduce((hidden, pattern) => hidden.replace(pattern, (_whole, kept) => `${typeof kept === "string" ? kept : ""}${HIDDEN}`), String(text));
}

/** Whether `text` holds anything hideSecrets would hide. */
export const looksSecret = (text) => hideSecrets(text) !== String(text);
