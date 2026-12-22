import { getCurrentUser } from "@/providers/auth/session";
import {
  ARTIFACT_NAME_HEADER,
  MAX_ARTIFACT_BYTES,
  createCodeArtifact,
  decodeArtifactName,
  readArtifactBody,
} from "@/lib/code-artifacts";

export const runtime = "nodejs";

function fail(error: string, status: number, extra?: Record<string, string>) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

export async function POST(request: Request) {
  // The desktop uploader makes this request from its authenticated Node process.
  if (request.headers.has("origin")) return fail("origin-forbidden", 403);
  if (request.headers.get("content-type") !== "application/octet-stream") {
    return fail("unsupported-upload", 415);
  }
  const user = await getCurrentUser();
  if (!user) return fail("sign-in-required", 401);

  const name = decodeArtifactName(request.headers.get(ARTIFACT_NAME_HEADER));
  if (!name) return fail("invalid-name", 400);
  if (Number(request.headers.get("content-length")) > MAX_ARTIFACT_BYTES) {
    return fail("file-too-large", 413);
  }
  const bytes = await readArtifactBody(request).catch(() => undefined);
  if (bytes === undefined || bytes?.byteLength === 0) return fail("invalid-file", 400);
  if (!bytes) return fail("file-too-large", 413);

  const result = await createCodeArtifact(user.id, name, bytes);
  if (result.retryAfter !== undefined) {
    return fail("daily-limit", 429, { "Retry-After": String(result.retryAfter) });
  }
  return Response.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
}
