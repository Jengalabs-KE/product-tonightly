/** Again, a few times, when the database broke a deadlock: a withdrawal must not fail. Nothing was written. */
export async function retrying<T>(run: () => Promise<T>): Promise<T> {
  for (let left = 5; ; left--) {
    try {
      return await run();
    } catch (e) {
      if (left <= 0 || (e as { code?: string }).code !== "40P01") throw e;
    }
  }
}
