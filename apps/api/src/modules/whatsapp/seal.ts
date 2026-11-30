import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Seals a webhook event before it is stored in the inbox (it holds a phone number and maybe the
 * text of a message). AES-256-GCM with the gateway's contact key; the event key is bound in as
 * associated data, so a sealed body cannot be moved to another row.
 */
export function seal(keyHex: string, aad: string, plain: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  c.setAAD(Buffer.from(`wa-inbox:${aad}`));
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]);
}

export function open(keyHex: string, aad: string, sealed: Buffer): string {
  const d = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), sealed.subarray(0, 12));
  d.setAAD(Buffer.from(`wa-inbox:${aad}`));
  d.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([d.update(sealed.subarray(28)), d.final()]).toString("utf8");
}
