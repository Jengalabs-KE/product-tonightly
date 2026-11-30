/**
 * Is the local mock of B09's pending venue routes on? Only when VENUE_MOCK=1 AND TONIGHTLY_ENV is
 * "local" or "test", so a leftover flag can never switch it on in staging or production.
 * Kept apart from the mock so its fixtures load only when it is on.
 */
export const venueMockOn = (): boolean => process.env.VENUE_MOCK === "1" && ["local", "test"].includes(process.env.TONIGHTLY_ENV ?? "");

export const loadVenueMock = () => import("./handlers");
