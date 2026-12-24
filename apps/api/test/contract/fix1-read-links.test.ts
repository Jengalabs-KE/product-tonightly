/** p1wire fix1, finding 3: photos in Take views carry signed read links, only for viewers who may see the Take. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryUploadSigner, setUploadSigner } from "../../src/modules/system/uploads";
import { expectError, follow, takesEnv, quick, type TakesEnv } from "../../src/modules/takes/test/helpers";

let env: TakesEnv;
let signer: MemoryUploadSigner;
beforeAll(async () => {
  env = await takesEnv();
  signer = new MemoryUploadSigner();
  setUploadSigner(signer);
});
afterAll(async () => {
  setUploadSigner(null);
  await env.close();
});

describe("signed read links for Take photos", () => {
  it("a viewer who may see the Take gets a link for each photo and the author's photo; a stranger to a friends-only Take gets none", async () => {
    const author = await env.person();
    const viewer = await env.person();
    const stranger = await env.person();
    const place = await env.place();
    const photo = `${author.userId}/plate-1.jpg`;
    const { take } = await author.api.call("createTake", quick(place, 4, { photos: [{ path: photo }] }));
    await env.admin.sql`update public.users set photo_path = ${`${author.userId}/11111111-1111-4111-8111-111111111111.png`} where id = ${author.userId}`;
    // Public Take: any viewer gets a link.
    const seen = (await viewer.api.call("getTake", { params: { takeId: take.id } })).take;
    expect(seen.photos[0]!.url).toContain(`/object/sign/takes/${photo}`);
    expect(seen.author!.photoUrl).toContain("/object/sign/avatars/");
    expect(seen.photos[0]!.path).toBeUndefined();
    // Friends-only: only followers see the Take, so only they get links.
    await env.admin.sql`insert into public.user_profiles (user_id, privacy)
                        values (${author.userId}, '{"visits":"friends","takes":"friends","plans":"friends","hide_from_search":false}')
                        on conflict (user_id) do update set privacy = excluded.privacy`;
    signer.reads.length = 0;
    await expectError(stranger.api.call("getTake", { params: { takeId: take.id } }), 404);
    expect((await stranger.api.call("listPlaceTakes", { params: { placeId: place } })).takes).toHaveLength(0);
    expect(signer.reads).toEqual([]);
    await follow(env, viewer.userId, author.userId, true);
    const friend = (await viewer.api.call("getTake", { params: { takeId: take.id } })).take;
    expect(friend.photos[0]!.url).toContain(`/object/sign/takes/${photo}`);
  });
});
