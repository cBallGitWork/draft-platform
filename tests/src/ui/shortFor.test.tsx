import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClubShort } from "../../../src/ui/ClubName";
import { ColumnHeads } from "../../../src/ui/ColumnHeads";
import { PickButton, PickRow } from "../../../src/ui/PickRow";
import { TAKES_THE_TAP } from "../../../src/ui/ShortFor";

// A club's three letters give its name (#5101, spec/12 S12.113): "NEW" read as the word "new".

const NEW_CLUB = { name: "Newcastle", shortName: "NEW" };
afterEach(cleanup);

describe("a club's three letters", () => {
  it("S12.113: give the club's name on hover and to a screen reader", () => {
    render(<ClubShort club={NEW_CLUB} />);
    expect(screen.getByTitle("Newcastle").textContent).toBe("NEW");
    expect(screen.getByLabelText("NEW, Newcastle")).toBeTruthy();
  });

  it("S12.113: say whom he meets and where the same way", () => {
    render(<ClubShort club={NEW_CLUB} atHome={false} />);
    expect(screen.getByTitle("Newcastle").textContent).toBe("NEW (A)");
  });

  it("S12.113: show the name beside them on a tap, until the next tap, Escape or a scroll", async () => {
    render(<ClubShort club={NEW_CLUB} />);
    const code = screen.getByText("NEW");
    const closings = [
      () => userEvent.click(code),
      () => userEvent.click(document.body),
      () => userEvent.keyboard("{Escape}"),
      () => Promise.resolve(fireEvent.scroll(document)),
    ];
    for (const close of closings) {
      await userEvent.click(code);
      expect(screen.getByRole("tooltip").textContent).toBe("Newcastle");
      await close();
      expect(screen.queryByRole("tooltip")).toBeNull();
    }
  });

  it("S12.113: name the club on a tap at the head of its column, and no other column's", async () => {
    render(
      <table>
        <ColumnHeads columns={{ home: { short: "NEW", long: "Newcastle" }, points: { short: "Pts", long: "Points" } }} clubs={["home"]} classOf={() => ""} />
      </table>,
    );
    await userEvent.click(screen.getByText("Pts"));
    expect(screen.queryByRole("tooltip")).toBeNull();
    await userEvent.click(screen.getByText("NEW"));
    expect(screen.getByRole("tooltip").textContent).toBe("Newcastle");
  });

  it("S12.113: leave a button, a link and a row that opens something their own tap", async () => {
    const press = vi.fn();
    render(
      <>
        <button type="button" onClick={press}>
          Hall <ClubShort club={NEW_CLUB} />
        </button>
        <a href="#match" onClick={press}>
          <ClubShort club={NEW_CLUB} />
        </a>
        <table>
          <tbody>
            <tr {...TAKES_THE_TAP} onClick={press}>
              <td>
                <ClubShort club={NEW_CLUB} />
              </td>
            </tr>
          </tbody>
        </table>
      </>,
    );
    expect(screen.getByRole("button", { name: "Hall NEW, Newcastle" })).toBeTruthy();
    for (const code of screen.getAllByText("NEW")) await userEvent.click(code);
    expect(press).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("S12.113: stand over a picked row's button for their hover, and a tap on them still picks the row once", async () => {
    const pick = vi.fn();
    render(
      <table>
        <tbody>
          <PickRow picked={false}>
            <td>
              <PickButton picked={false} onPick={pick}>
                Hall
              </PickButton>
            </td>
            <td>
              <ClubShort club={NEW_CLUB} />
            </td>
          </PickRow>
        </tbody>
      </table>,
    );
    await userEvent.click(screen.getByText("NEW"));
    expect(pick).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button"));
    expect(pick).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
