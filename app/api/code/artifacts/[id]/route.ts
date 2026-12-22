import { getCurrentUser } from "@/providers/auth/session";
import {
  ARTIFACT_EXPIRY_HEADER,
  ARTIFACT_NAME_HEADER,
  CODE_ORIGIN,
  readCodeArtifact,
} from "@/lib/code-artifacts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responseHeaders(origin: string | null) {
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Origin" });
  if (origin === CODE_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", CODE_ORIGIN);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Expose-Headers", `${ARTIFACT_NAME_HEADER}, ${ARTIFACT_EXPIRY_HEADER}`);
  }
  return headers;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  const headers = responseHeaders(origin);
  if (origin !== null && origin !== CODE_ORIGIN) return new Response(null, { status: 403, headers });
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(id)) return new Response(null, { status: 404, headers });
  if (!(await getCurrentUser())) return new Response(null, { status: 401, headers });
  const artifact = await readCodeArtifact(id);
  if (!artifact) return new Response(null, { status: 404, headers });

  const encodedName = encodeURIComponent(artifact.name);
  headers.set("Content-Type", "application/octet-stream");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "sandbox; default-src 'none'");
  headers.set("Content-Disposition", "attachment");
  headers.set(ARTIFACT_NAME_HEADER, encodedName);
  headers.set(ARTIFACT_EXPIRY_HEADER, artifact.expiresAt.toISOString());
  return new Response(new Uint8Array(artifact.bytes), { headers });
}
