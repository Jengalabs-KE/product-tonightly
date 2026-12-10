import { handler, type Handlers } from "../../lib/http";
import { activeAt, addDays, nairobiDay, toPublic } from "./rules";
import { readAdvisories } from "./store";

/**
 * `GET /advisories?cityId=…&at=…`: the area advisories on at that moment (now when `at` is left out),
 * read fresh. Public: it names the area, the level, the days and the staff message, never who raised it.
 */
export const advisoryHandlers: Handlers = {
  listAdvisories: handler("listAdvisories", async ({ deps, query }) => {
    const at = query.at ? new Date(query.at) : new Date();
    const list = await readAdvisories(deps, { fromDay: addDays(nairobiDay(at), -1), cityId: query.cityId });
    return { at: at.toISOString(), advisories: activeAt(list, at).map(toPublic) };
  }),
};
