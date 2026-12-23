// A button that asks before it acts (src/ui/ConfirmButton.tsx), pressed and answered.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Asked } from "../../../src/ui/ConfirmButton";

/** Presses the button named `label`, in `area` or anywhere on the page, and leaves its question up. */
export async function pressToAsk(label: string, { question }: Asked, area: HTMLElement = document.body) {
  await userEvent.click(await within(area).findByRole("button", { name: label }));
  await within(area).findByText(question);
}
/** Presses it, then yes. */
export async function pressAndSayYes(label: string, asked: Asked, area?: HTMLElement) {
  await pressToAsk(label, asked, area);
  await userEvent.click(screen.getByRole("button", { name: asked.yes }));
}
