/** Contract tests: Crews. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("crews", () => {
  it("create, read, rename, add, remove, hand over and delete", async () => {
    const owner = await signIn(env);
    const friend = await signIn(env);
    const other = await signIn(env);
    const stranger = await signIn(env);
    await friend.client.call("follow", { params: { userId: owner.userId } });
    await other.client.call("follow", { params: { userId: owner.userId } });
    // Following someone yourself is not enough to add them.
    await owner.client.call("follow", { params: { userId: stranger.userId } });

    // Only people you know: a stranger can't be added.
    await expectApiError(owner.client.call("createCrew", { body: { name: "Bad", memberIds: [stranger.userId] } }), 400);
    const { crew } = await owner.client.call("createCrew", { body: { name: "Sunday brunch", memberIds: [friend.userId] } });
    expect(crew).toMatchObject({ name: "Sunday brunch", myRole: "owner" });
    expect(crew.members.map((m) => m.userId).sort()).toEqual([owner.userId, friend.userId].sort());

    expect((await friend.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("member");
    await expectApiError(stranger.client.call("getCrew", { params: { crewId: crew.id } }), 404);
    expect((await friend.client.call("listCrews")).crews).toEqual([{ id: crew.id, name: "Sunday brunch", memberCount: 2, myRole: "member" }]);

    await expectApiError(friend.client.call("updateCrew", { params: { crewId: crew.id }, body: { name: "Mine now" } }), 403);
    expect((await owner.client.call("updateCrew", { params: { crewId: crew.id }, body: { name: "Brunch club" } })).crew.name).toBe("Brunch club");

    await expectApiError(friend.client.call("addCrewMember", { params: { crewId: crew.id }, body: { userId: other.userId } }), 403);
    const added = await owner.client.call("addCrewMember", { params: { crewId: crew.id }, body: { userId: other.userId } });
    expect(added.crew.members).toHaveLength(3);
    await expectApiError(owner.client.call("addCrewMember", { params: { crewId: crew.id }, body: { userId: stranger.userId } }), 400);

    await expectApiError(friend.client.call("removeCrewMember", { params: { crewId: crew.id, userId: other.userId } }), 403);
    await other.client.call("removeCrewMember", { params: { crewId: crew.id, userId: other.userId } });

    // The owner leaves: the earliest member takes over.
    await owner.client.call("removeCrewMember", { params: { crewId: crew.id, userId: owner.userId } });
    expect((await friend.client.call("getCrew", { params: { crewId: crew.id } })).crew.myRole).toBe("owner");
    await expectApiError(owner.client.call("deleteCrew", { params: { crewId: crew.id } }), 404);
    await friend.client.call("deleteCrew", { params: { crewId: crew.id } });
    await expectApiError(friend.client.call("getCrew", { params: { crewId: crew.id } }), 404);
  });
});
