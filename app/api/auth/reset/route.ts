import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  hashPassword,
  normalizeEmail,
  normalizePassword,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const ResetSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z
    .string()
    .refine((p) => normalizePassword(p).length >= 8, "New password must be at least 8 characters."),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ResetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const email = normalizeEmail(parsed.data.email);
  const ip = getClientIp(request);
  const limit = checkRateLimit(`reset:${ip}:${email}`);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many reset attempts. Try again in ${limit.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json({ error: "Incorrect email or password" }, { status: 401 });
  }

  const ok = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!ok) {
    return NextResponse.json({ error: "Incorrect email or password" }, { status: 401 });
  }

  const nextHash = await hashPassword(parsed.data.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash: nextHash } }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
  ]);

  await clearSessionCookie();
  return NextResponse.json({ ok: true, message: "Password updated and all active sessions revoked." });
}
