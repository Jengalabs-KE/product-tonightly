import { createApi } from "@tonightly/core";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Null until EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set (pnpm env:local). */
export const api = url && anonKey ? createApi({ url, anonKey }) : null;
