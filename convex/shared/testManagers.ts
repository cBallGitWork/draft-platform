import { testModeOn } from "./e2eGate";

// Test mode's seeded people (spec/20, S20.17, S20.27, S20.28, S20.49). A bot is known by his email
// alone, so nothing about him is kept on his team, and nobody is one while test mode is off.

/** The seeded people's emails' domain: example.com's, which never receives mail. */
export const SEEDED_DOMAIN = "e2e.example.com";
/** The email of the commissioner of the seeded league tagged `tag`. */
export const seededCommissioner = (tag: string) => `commissioner-${tag}@${SEEDED_DOMAIN}`;
/** The domain under which each test league has one of its own for its bots. */
const BOTS_DOMAIN = `bots.${SEEDED_DOMAIN}`;
const BOT_EMAIL = new RegExp(`^[^@]+@[a-z0-9]+\\.${BOTS_DOMAIN.replaceAll(".", "\\.")}$`);

/** The email of the bot called `name` in the test league tagged `tag`: he shows as `name`, the part
 *  before the @ (displayNames.ts). */
export const botEmail = (name: string, tag: string) => `${name}@${tag}.${BOTS_DOMAIN}`;

/** Whether `email` is a seeded bot's: never, unless this deployment has the test-only setting on. */
export const isTestManager = (email: string | undefined): boolean => testModeOn() && email !== undefined && BOT_EMAIL.test(email);
