import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "pt_session";
export const SESSION_TTL_DAYS = 7;

export interface AuthenticatedCaller {
  userId: number;
  email: string;
  fullName: string;
  sessionId: number;
  roles: string[];
  permissions: string[];
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Stage 8 rule: trim leading/trailing whitespace on passwords,
 * but NEVER lowercase them.
 */
export function normalizePassword(password: string): string {
  return password.trim();
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(normalizePassword(password), 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(normalizePassword(password), hash);
}

export function hashSessionToken(rawToken: string): string {
  const secret = process.env.SESSION_SECRET?.trim() || "local-dev-session-pepper";
  return crypto.createHmac("sha256", secret).update(rawToken).digest("hex");
}

/**
 * Creates a fresh cryptographic random token on every sign-in and stores only
 * its HMAC-SHA256 hash in the server-side `sessions` table.
 * Notice: NO role or permission is copied into `sessions`.
 */
export async function createSession(userId: number): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

export async function deleteSessionByRawToken(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await prisma.session.deleteMany({ where: { tokenHash } });
}

export async function setSessionCookie(rawToken: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Resolves the caller's live identity, roles, and inherited permissions from
 * PostgreSQL on EVERY request (Brief 1 Step 4 & Step 8).
 *
 * Deleting a row in `user_roles` immediately removes that role and all of its
 * inherited permissions on the very next request without waiting for session expiry.
 */
export async function getAuthenticatedCallerFromToken(
  rawToken: string | undefined
): Promise<AuthenticatedCaller | null> {
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          userRoles: {
            include: {
              role: {
                include: {
                  rolePermissions: {
                    include: {
                      permission: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  const roles = session.user.userRoles.map((ur) => ur.role.name);
  const permissionSet = new Set<string>();
  for (const ur of session.user.userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissionSet.add(rp.permission.code);
    }
  }

  return {
    userId: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    sessionId: session.id,
    roles,
    permissions: Array.from(permissionSet),
  };
}

export async function getAuthenticatedCaller(): Promise<AuthenticatedCaller | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getAuthenticatedCallerFromToken(rawToken);
}

export function hasPermission(caller: AuthenticatedCaller, code: string): boolean {
  return caller.permissions.includes(code);
}
