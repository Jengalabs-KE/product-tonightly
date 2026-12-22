/** Where the journey test runs. Local only; every value here is made up for the test. */
import path from "node:path";
import { fileURLToPath } from "node:url";

export const JOURNEY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ROOT = path.resolve(JOURNEY_DIR, "../..");
export const API_PORT = 5186;
export const WEB_PORT = 5188;
export const API = `http://127.0.0.1:${API_PORT}`;
export const WEB = `http://127.0.0.1:${WEB_PORT}`;
export const DB_NAME = "tonightly_journey_test";
export const DB_CONTAINER = "supabase_db_tonightly";
export const DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:54422/${DB_NAME}`;
export const SMS_FILE = path.join(JOURNEY_DIR, ".out", "sms.jsonl");
/** Lets the web server tell the API guests apart, so each made-up guest has their own rate limit. */
export const GATEWAY_SECRET = "journey-test-only-made-up-gateway-value";

export const PLACES = {
  acacia: { id: "10000000-0000-4000-8000-000000000001", name: "Journey Acacia" },
  baobab: { id: "10000000-0000-4000-8000-000000000002", name: "Journey Baobab" },
  corner: { id: "10000000-0000-4000-8000-000000000003", name: "Journey Corner" },
} as const;
export type PlaceKey = keyof typeof PLACES;

/** The two twin places, named in either order. */
export const FULL_TIE = /A full tie between Journey (Acacia and Journey Baobab|Baobab and Journey Acacia)/;
