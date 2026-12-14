import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/providers/auth/session";
import { connectMongo } from "@/providers/database/mongodb/connection";
import { createSession } from "@/providers/auth/session";
import { UserModel } from "@zmzai/db";

const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), challenge: proof }),
  z.object({ action: z.literal("exchange"), code: proof, verifier: proof }),
]);
const digest = (str: string) =>
  createHash("sha256").update(str).digest("base64url");
const fail = (status: number) => NextResponse.json({ ok: false }, { status });
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail(415);
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400);
  const data = input.data;
  if (data.action === "approve") {
    const user = await getCurrentUser();
    if (!user) return fail(401);
    const db = await connectMongo();
    const grants = db.connection.collection("desktopgrants");
    await grants.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const code = randomBytes(32).toString("base64url");
    await grants.insertOne({
      digest: digest(code),
      challenge: data.challenge,
      userId: user.id,
      expiresAt: new Date(Date.now() + 60000),
    });
    return NextResponse.json(
      { code },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const db = await connectMongo();
  const grant = await db.connection
    .collection("desktopgrants")
    .findOneAndDelete({
      digest: digest(data.code),
      challenge: digest(data.verifier),
      expiresAt: { $gt: new Date() },
    });
  if (!grant) return fail(401);
  const user = await UserModel.findById(grant.userId);
  if (
    !user ||
    user.status !== "active" ||
    (!user.emailVerified && user.role !== "admin")
  )
    return fail(403);
  await createSession(user);
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
