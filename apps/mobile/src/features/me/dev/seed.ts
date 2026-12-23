/**
 * Dev only: fills a PRIVATE preview database with a made-up social life for one signed-up account,
 * so every B17 screen has something to show: friends from packages/fixtures (made-up names, no
 * phone numbers), their Takes, reactions and comments, a Crew, saves and lists, shared visits,
 * Activity rows and one moderation notice. Never run against the shared `postgres` database.
 */

type Sql = {
  begin<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
  unsafe(q: string, args?: unknown[]): Promise<Array<Record<string, unknown>>>;
};

const FRIENDS = ["amani", "wanjiru", "otieno", "achieng", "brian", "kamau", "zawadi", "baraka"];
/** Mutual follows; the rest only follow you or you them. */
const MUTUAL = new Set(["amani", "wanjiru", "otieno", "achieng", "brian"]);

export async function seedDemo(sql: Sql, userId: string): Promise<{ friends: number; takes: number }> {
  // A dynamic import: this file runs as CommonJS under tsx, and the fixtures package is ESM only.
  const { buildWorld, middayAnchor } = await import("@tonightly/fixtures");
  const world = buildWorld({ anchor: middayAnchor(new Date()) });
  const t = world.tables as unknown as Record<string, Array<Record<string, unknown>>>;
  const people = (t.users ?? []).filter((u) => FRIENDS.includes(String(u.fixture_key).replace("person:", "")));
  const places = new Set((await sql.unsafe("select id from public.places")).map((r) => String(r.id)));
  const takes = (t.takes ?? []).filter((k) => k.target_type === "place" && places.has(String(k.target_id)));
  const day = 86_400_000;
  const now = Date.now();
  let n = 0;

  await sql.begin(async (tx) => {
    await tx.unsafe("select private.refuse_if_testers()"); // pt3: never beside testers' data
    for (const p of people) {
      const key = String(p.fixture_key).replace("person:", "");
      // Every account hangs off an auth.users anchor (B09's createAccount).
      await tx.unsafe("select private.create_auth_anchor($1) where not exists (select 1 from auth.users where id = $1)", [p.id]);
      await tx.unsafe(
        `insert into public.users (id, kind, first_name, handle, declared_18_plus, language, trust_score, status, created_at)
         values ($1, 'member', $2, $3, true, 'en', 0.7, 'active', now() - interval '60 days') on conflict (id) do nothing`,
        [p.id, p.first_name, `${key}.ke`],
      );
      await tx.unsafe(
        `insert into public.user_profiles (user_id, bio, favourite_cuisine, persona, privacy)
         values ($1, $2, $3, 'young_professional', '{"visits":"friends","takes":"everyone","plans":"friends","hide_from_search":false}'::jsonb)
         on conflict (user_id) do nothing`,
        [p.id, `Out most Fridays. ${key === "amani" ? "Organises the crew." : "Here for the food."}`, key === "brian" ? "Street food" : "Nyama choma"],
      );
      await tx.unsafe("insert into public.follows (follower_id, followed_id) values ($1, $2) on conflict do nothing", [userId, p.id]);
      if (MUTUAL.has(key) || key === "zawadi") await tx.unsafe("insert into public.follows (follower_id, followed_id) values ($1, $2) on conflict do nothing", [p.id, userId]);
    }
    // Friends' Takes over the last 12 days.
    const authors = new Set(people.map((p) => String(p.id)));
    const theirs = takes.filter((k) => authors.has(String(k.author_id))).slice(0, 14);
    for (const [i, k] of theirs.entries()) {
      await tx.unsafe(
        `insert into public.takes (id, place_id, author_id, overall, body, criteria, language, tags, verification_level, status, created_at)
         values ($1, $2, $3, $4, $5, $6::jsonb, 'en', $7::text[], $8, 'live', $9) on conflict (id) do nothing`,
        [k.id, k.target_id, k.author_id, k.overall, k.text, k.criteria ?? {}, k.tags ?? [], i % 3 === 0 ? "v2" : i % 3 === 1 ? "v1" : "v0", new Date(now - (i + 1) * 0.8 * day).toISOString()],
      );
      n++;
      if (i < 4) {
        for (const [j, p] of people.slice(0, 3).entries()) {
          if (p.id === k.author_id) continue;
          await tx.unsafe("insert into public.take_reactions (take_id, user_id, kind) values ($1, $2, $3) on conflict do nothing", [k.id, p.id, j === 0 ? "yummy" : "helpful"]);
        }
      }
    }
    // A comment and the author's reply on the newest one.
    const first = theirs[0];
    const [had] = first ? await tx.unsafe("select 1 from public.take_comments where take_id = $1 limit 1", [first.id]) : [];
    if (first && !had) {
      const other = people.find((p) => p.id !== first.author_id)!;
      const [cm] = await tx.unsafe(
        "insert into public.take_comments (take_id, author_id, body, created_at) values ($1, $2, $3, now() - interval '5 hours') returning id",
        [first.id, other.id, "Did you need to book, or just walk in?"],
      );
      await tx.unsafe(
        "insert into public.take_comments (take_id, author_id, parent_id, body, created_at) values ($1, $2, $3, $4, now() - interval '3 hours')",
        [first.id, first.author_id, cm!.id, "Walked in at 7, but it was full by 8. Book on a Friday."],
      );
    }
    // Your own Takes (one with a hidden-pending notice).
    const mine = [...places].slice(5, 8);
    const myTakes: string[] = [];
    for (const [i, pid] of mine.entries()) {
      const [row] = await tx.unsafe(
        `insert into public.takes (place_id, author_id, overall, body, criteria, language, tags, verification_level, status, created_at)
         values ($1, $2, $3, $4, $5::jsonb, 'en', $6::text[], $7, $8, $9) returning id`,
        [pid, userId, [4.5, 4, 3][i], ["The lamb chops were unreal. Service was slow at first, but the live band made the night.", "Good coffee, calm in the morning. Gets loud after 6.", "Call 0712 345 678 for a table"][i],
          i === 0 ? { food: 5, service: 3, vibe: 5, value: 4 } : {}, i === 0 ? ["live-band"] : [], i === 0 ? "v2" : "v0", i === 2 ? "hidden_pending" : "live",
          new Date(now - (i + 1) * 2 * day).toISOString()],
      );
      myTakes.push(String(row!.id));
    }
    await tx.unsafe(
      `insert into public.moderation_notices (user_id, target_table, target_id, action, category, auto, message, appeal_until, created_at)
       values ($1, 'takes', $2, 'hide', 'harm', true, $3, now() + interval '14 days', now() - interval '20 hours')`,
      [userId, myTakes[2], "We hid your Take because it has a phone number in it. Edit the number out, or appeal if we got it wrong."],
    );
    // Saves and lists.
    const saveIds = [...places].slice(20, 26);
    for (const [i, pid] of saveIds.entries()) {
      await tx.unsafe("insert into public.saves (user_id, place_id, folder) values ($1, $2, $3) on conflict do nothing", [userId, pid, i < 2 ? "Date night" : i < 3 ? "Sunday brunch" : null]);
    }
    // A Crew.
    const [crew] = await tx.unsafe("insert into public.crews (name, created_by) values ('Friday crew', $1) returning id", [userId]);
    await tx.unsafe("insert into public.crew_members (crew_id, user_id, role) values ($1, $2, 'owner') on conflict do nothing", [crew!.id, userId]);
    for (const p of people.slice(0, 4)) await tx.unsafe("insert into public.crew_members (crew_id, user_id, role) values ($1, $2, 'member') on conflict do nothing", [crew!.id, p.id]);
    // Shared visits.
    for (const [i, p] of people.slice(3, 6).entries()) {
      await tx.unsafe(
        `insert into public.visits (user_id, place_id, visit_date, evidence, shared) select $1, $2, current_date - $3::int, 'self', true
         where not exists (select 1 from public.visits where user_id = $1 and place_id = $2)`,
        [p.id, [...places][40 + i], i + 1],
      );
    }
    // Activity.
    const rows: Array<[string, string, string, string, number, boolean]> = [
      ["plan_pitch", "Wanjiru pitched Kiko's Kitchen for Friday.", "You in?", "tonightly://plan/00000000-0000-4000-8000-000000000001/vote", 0.03, false],
      ["plan_nudge", "3 of 5 voted.", "Huddle closes at 6pm.", "tonightly://plan/00000000-0000-4000-8000-000000000001/vote", 1, false],
      ["take_comment", "Otieno commented on your Take.", "\"Was the band there on a Thursday too?\"", `tonightly://take/${myTakes[0]}`, 3, false],
      ["plan_locked", "It's on: Friday, 8pm at Saffron Yard.", "Table for 5.", "tonightly://plan/00000000-0000-4000-8000-000000000001", 5, true],
      ["new_near_you", "New this week:", "6 new places opened in Westlands.", "tonightly://explore", 50, true],
      ["review_nudge", "How was Saffron Yard?", "Tell your crew in 20 seconds.", "tonightly://tonight", 80, true],
    ];
    for (const [type, title, body, url, hoursAgo, opened] of rows) {
      await tx.unsafe(
        `insert into public.notifications (user_id, type, channel, state, content, created_at, sent_at, opened_at)
         values ($1, $2, 'push', $3, $4::jsonb, now() - make_interval(secs => $5::float8 * 3600), now() - make_interval(secs => $5::float8 * 3600), case when $6 then now() else null end)`,
        [userId, type, opened ? "opened" : "sent", { title, body, url }, hoursAgo, opened],
      );
    }
  });
  return { friends: people.length, takes: n };
}
