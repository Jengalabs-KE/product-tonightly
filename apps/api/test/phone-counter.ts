import { tmpdir } from "node:os";
import { join } from "node:path";

/** Where the run's fake-phone counter lives (one file per test database). */
export const PHONE_COUNTER = join(tmpdir(), `tonightly-api-phones-${process.env.TEST_DB_NAME ?? "tonightly_api_test"}`);
