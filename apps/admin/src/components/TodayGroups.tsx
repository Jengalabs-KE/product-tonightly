import Link from "next/link";
import type { HomeCounts } from "../server/data.ts";
import { todayGroups } from "./today-groups.ts";

/** The three cards on Today. */
export function TodayGroups({ counts }: { counts: HomeCounts }) {
  return (
    <div className="today-cards">
      {todayGroups(counts).map((g) => (
        <section key={g.id} className="card today-card" aria-labelledby={`today-${g.id}`} data-testid={`today-group-${g.id}`}>
          <h2 id={`today-${g.id}`}>{g.title}</h2>
          {g.allZero ? (
            <p className="all-clear" data-testid={`today-calm-${g.id}`}>
              <span className="tick" aria-hidden="true">
                ✓
              </span>
              {g.calm}
            </p>
          ) : (
            <div className="tiles">
              {g.tiles.map((t) => (
                <Link key={t.label} href={t.href} className={`tile${t.alert && t.n > 0 ? " alert" : ""}${t.n === 0 ? " zero" : ""}`}>
                  <div className="n">{t.n}</div>
                  <div className="l">{t.label}</div>
                </Link>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
