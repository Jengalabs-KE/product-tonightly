/** Where poster images wait for the discovery pipeline. Swap for object storage in production. */
export interface MediaStore {
  put(key: string, bytes: Buffer, mimeType: string, at: Date, owner?: string): Promise<void>;
  get(key: string): Promise<{ bytes: Buffer; mimeType: string; at: Date } | undefined>;
  delete(key: string): Promise<boolean>;
  list(): Promise<Array<{ key: string; at: Date; owner?: string }>>;
}

export class MemoryMediaStore implements MediaStore {
  private readonly items = new Map<string, { bytes: Buffer; mimeType: string; at: Date; owner?: string }>();
  async put(key: string, bytes: Buffer, mimeType: string, at: Date, owner?: string): Promise<void> {
    this.items.set(key, { bytes, mimeType, at, ...(owner ? { owner } : {}) });
  }
  async get(key: string) {
    return this.items.get(key);
  }
  async delete(key: string): Promise<boolean> {
    return this.items.delete(key);
  }
  async list(): Promise<Array<{ key: string; at: Date; owner?: string }>> {
    return [...this.items.entries()].map(([key, v]) => ({ key, at: v.at, ...(v.owner ? { owner: v.owner } : {}) }));
  }
}
