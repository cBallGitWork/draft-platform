// An email address as the site stores and checks it. Pure, so a form can ask what the server will.

/** How every email is stored and compared, so "Craig@X.com " and "craig@x.com" are one. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** The longest an email address can be (RFC 5321's path limit, less its angle brackets). */
export const EMAIL_MAX = 254;

/** Whether a (normalised) email can be an address at all: an @ and no longer than `EMAIL_MAX`.
 *  The closed beta checks no more, and every door in (the admin's `add`, an invite, a sign-in ask,
 *  a new league's commissioner) asks this. */
export const isEmailAddress = (email: string) => email.includes("@") && email.length <= EMAIL_MAX;
