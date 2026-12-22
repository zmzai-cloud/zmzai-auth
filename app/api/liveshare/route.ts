import { createHash, randomBytes } from "node:crypto";
import { getCurrentUser } from "@/providers/auth/session";
import { connectMongo } from "@/providers/database/mongodb/connection";
import { UserModel } from "@zmzai/db";
import { z } from "zod";

const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), challenge: proof }),
  z.object({ action: z.literal("exchange"), code: proof, verifier: proof }),
]);
const digest = (value: string) => createHash("sha256").update(value).digest("base64url");
const fail = (status: number) => Response.json({ ok: false }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(415);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400);
  const data = input.data;
  if (data.action === "approve") {
    const origin = request.headers.get("origin");
    try {
      if (!origin || new URL(origin).host !== request.headers.get("host")) return fail(403);
    } catch {
      return fail(403);
    }
    const user = await getCurrentUser();
    if (!user) return fail(401);
    const db = await connectMongo();
    const grants = db.connection.collection("livesharegrants");
    await grants.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const code = randomBytes(32).toString("base64url");
    await grants.insertOne({ digest: digest(code), challenge: data.challenge, userId: user.id, expiresAt: new Date(Date.now() + 60000) });
    return Response.json({ code }, { headers: { "Cache-Control": "no-store" } });
  }
  const db = await connectMongo();
  const grant = await db.connection.collection("livesharegrants").findOneAndDelete({
    digest: digest(data.code), challenge: digest(data.verifier), expiresAt: { $gt: new Date() },
  });
  if (!grant) return fail(401);
  const user = await UserModel.findById(grant.userId);
  if (!user || user.status !== "active" || (!user.emailVerified && user.role !== "admin")) return fail(403);
  return Response.json({ userId: String(user._id), displayName: user.name || user.email.split("@")[0] }, {
    headers: { "Cache-Control": "no-store" },
  });
}
