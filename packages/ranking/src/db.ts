/**
 * The one thing this package needs from a database driver. A `pg` Client or Pool fits, and so does
 * the API's own wrapper. Calls run as the service key (the ranking schema is not granted to the app
 * roles).
 */
export interface Queryable {
  query<R = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: R[] }>;
}
