/**
 * How much room the lines above every page take ("You're offline", "your crew hasn't been told"), and the safe area the
 * page then no longer keeps itself. When it changes, the whole page moves. 0 where no app stands around the page.
 */
import { createContext, useContext } from "react";

const Room = createContext(0);
export const LinesAbove = Room.Provider;
export const useLinesAbove = (): number => useContext(Room);
