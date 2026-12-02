/**
 * Claim photos, stored privately by their SHA-256 (the evidence hash on
 * chain). On Vercel: a private Blob store (reads need the store's token).
 * Locally: a private folder (`PHOTO_DIR`) only the locally served routes read.
 */
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { get, put } from "@vercel/blob";

export interface StoredPhoto {
  bytes: Uint8Array;
  mime: "image/jpeg" | "image/png";
}

export interface PhotoStore {
  save(hash: string, photo: StoredPhoto): Promise<void>;
  load(hash: string): Promise<StoredPhoto | null>;
}

const HASH = /^0x[0-9a-f]{64}$/;

function checkHash(hash: string): void {
  if (!HASH.test(hash)) throw new Error("Not a photo hash");
}

export function mimeOf(bytes: Uint8Array): StoredPhoto["mime"] | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  return null;
}

export function localStore(dir: string): PhotoStore {
  mkdirSync(dir, { recursive: true });
  return {
    async save(hash, photo) {
      checkHash(hash);
      writeFileSync(join(dir, hash.slice(2)), photo.bytes, { mode: 0o600 });
    },
    async load(hash) {
      checkHash(hash);
      const path = join(dir, hash.slice(2));
      if (!existsSync(path)) return null;
      const bytes = new Uint8Array(readFileSync(path));
      const mime = mimeOf(bytes);
      return mime ? { bytes, mime } : null;
    },
  };
}

export function blobStore(): PhotoStore {
  return {
    async save(hash, photo) {
      checkHash(hash);
      await put(`claims/${hash.slice(2)}`, Buffer.from(photo.bytes), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: photo.mime,
      });
    },
    async load(hash) {
      checkHash(hash);
      const file = await get(`claims/${hash.slice(2)}`, { access: "private" });
      if (!file || file.statusCode !== 200) return null;
      const bytes = new Uint8Array(await new Response(file.stream).arrayBuffer());
      const mime = mimeOf(bytes);
      return mime ? { bytes, mime } : null;
    },
  };
}

/** The Blob store when its token is set (Vercel), otherwise the local folder. */
export function photoStore(env: Record<string, string | undefined> = process.env): PhotoStore {
  if (env.BLOB_READ_WRITE_TOKEN) return blobStore();
  if (env.PHOTO_DIR) return localStore(env.PHOTO_DIR);
  throw new Error("No photo store: connect a private Blob store or set PHOTO_DIR");
}
