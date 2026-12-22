import { randomBytes } from "node:crypto";
import { connectMongo } from "@/providers/database/mongodb/connection";

export const CODE_ORIGIN = "https://code.zmzai.cloud";
export const MAX_ARTIFACT_BYTES = 8 * 1024 * 1024;
export const ARTIFACT_NAME_HEADER = "X-Code-Artifact-Name";
export const ARTIFACT_EXPIRY_HEADER = "X-Code-Artifact-Expires";
const DAY = 24 * 60 * 60 * 1000;
const DAILY_LIMIT = 12;

interface CodeArtifact {
  _id: string;
  name: string;
  ownerId: string;
  bytes: Buffer;
  expiresAt: Date;
}

interface UploadCounter {
  _id: string;
  count: number;
  expiresAt: Date;
}

async function collections() {
  const { connection } = await connectMongo();
  if (!connection.db) throw new Error("Artifact database unavailable");
  return {
    artifacts: connection.db.collection<CodeArtifact>("codeartifacts", { promoteBuffers: true }),
    uploads: connection.db.collection<UploadCounter>("codeartifactuploads"),
  };
}

let expiryIndexes: Promise<unknown> | undefined;

export async function createCodeArtifact(ownerId: string, name: string, bytes: Uint8Array) {
  const { artifacts, uploads } = await collections();
  expiryIndexes ??= Promise.all([
    artifacts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    uploads.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).catch((error) => {
    expiryIndexes = undefined;
    throw error;
  });
  await expiryIndexes;

  const now = Date.now();
  const day = Math.floor(now / DAY);
  const nextDay = new Date((day + 1) * DAY);
  const usage = await uploads.findOneAndUpdate(
    { _id: `${ownerId}:${day}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: nextDay } },
    { upsert: true, returnDocument: "after" },
  );
  if (!usage || usage.count > DAILY_LIMIT) {
    return { retryAfter: Math.max(1, Math.ceil((nextDay.getTime() - now) / 1000)) };
  }

  const id = randomBytes(24).toString("base64url");
  const expiresAt = new Date(now + 7 * DAY);
  await artifacts.insertOne({ _id: id, ownerId, name, bytes: Buffer.from(bytes), expiresAt });
  const url = new URL("/liveshare/", CODE_ORIGIN);
  url.searchParams.set("share", id);
  return { url: url.href, expiresAt: expiresAt.toISOString() };
}

export async function readCodeArtifact(id: string) {
  const { artifacts } = await collections();
  return artifacts.findOne({ _id: id, expiresAt: { $gt: new Date() } });
}

export function decodeArtifactName(value: string | null) {
  if (!value || value.length > 1500) return null;
  try {
    const name = decodeURIComponent(value).normalize("NFC").trim();
    if (name === "." || name === ".." || /[\\/\p{Cc}\u202A-\u202E\u2066-\u2069]/u.test(name)) return null;
    if (!name || Buffer.byteLength(name, "utf8") > 255) return null;
    return name;
  } catch {
    return null;
  }
}

export async function readArtifactBody(request: Request) {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  try {
    const chunks = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > MAX_ARTIFACT_BYTES) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}
