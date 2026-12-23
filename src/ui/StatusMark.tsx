import { flagWords, type HisFlag } from "../shared/words";
import { Placeholder } from "./Placeholder";

/** A man's status chip, for one out or doubtful alone (S05.58): its place, greyed until the chips
 *  are drawn (S05.59, #2669), saying what he is on hover (S12.8). `className` sizes and places it. */
export function StatusMark({ flag, className }: { flag: HisFlag | undefined; className: string }) {
  const words = flag === undefined ? null : flagWords(flag);
  return words === null ? null : <Placeholder label={words} className={className} />;
}
