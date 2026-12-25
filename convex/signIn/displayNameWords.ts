import { DISPLAY_NAME_MAX } from "../leagues/leagueLimits";

// What a manager is told when his display name can't be kept (spec/25 S25.3), in one place for
// Craig to change.

export const displayNameRefusals = {
  blank: "Your name can't be blank.",
  tooLong: `That's too long. Keep it to ${DISPLAY_NAME_MAX} characters.`,
  taken: (name: string) => `Someone in your league is already called ${name}`, // Craig's line, S25.16
};
