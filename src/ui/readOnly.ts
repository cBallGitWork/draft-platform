import { createContext, useContext } from "react";

/** Whether the settings inside are only read: each control (Choice, TickBox, NumberBox) is then the
 *  words or the number it holds, in its place, with nothing to press (spec/03 `S03.18`). The league's
 *  Rules page sets it; anywhere else they are controls. */
export const ReadOnlyContext = createContext(false);
export const useReadOnly = () => useContext(ReadOnlyContext);

/** A setting's words or number where its control would stand, as tall, so its row keeps its height. */
export const SETTING_VALUE = "inline-flex min-h-filter items-center font-semibold text-fact";
