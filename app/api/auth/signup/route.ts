import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  hashPassword,
  normalizeEmail,
  normalizePassword,
  setSessionCookie,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const SignupSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(100),
  email: z.string().email("Enter a valid email address."),
  password: z
    .string()
    .refine((p) => normalizePassword(p).length >= 8, "Password must be at least 8 characters."),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const email = normalizeEmail(parsed.data.email);
  const ip = getClientIp(request);
  const limit = checkRateLimit(`signup:${ip}:${email}`);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Too many signup attempts. Try again in ${limit.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "Unable to create account with those details." }, { status: 409 });
  }

  const defaultRole = await prisma.role.findUnique({ where: { name: "parent_student" } });
  if (!defaultRole) {
    return NextResponse.json({ error: "RBAC roles are not seeded." }, { status: 500 });
  }

  const passwordHash = await hashPassword(parsed.data.password);

  // Self-signup always receives lowest privilege (`parent_student`) via `user_roles`
  const user = await prisma.user.create({
    data: {
      email,
      fullName: parsed.data.fullName,
      passwordHash,
      userRoles: {
        create: { roleId: defaultRole.id },
      },
    },
  });

  const { rawToken, expiresAt } = await createSession(user.id);
  await setSessionCookie(rawToken, expiresAt);

  return NextResponse.json(
    { ok: true, user: { id: user.id, email: user.email, fullName: user.fullName } },
    { status: 201 }
  );
}
