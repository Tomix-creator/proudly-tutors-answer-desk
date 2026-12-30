import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedCaller, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const RoleMutationSchema = z.object({
  userId: z.number().int().positive(),
  roleName: z.enum(["parent_student", "tutor", "admin"]),
  action: z.enum(["assign", "revoke"]),
});

export async function GET() {
  const caller = await getAuthenticatedCaller();
  if (!caller) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPermission(caller, "manage_roles")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    orderBy: { id: "asc" },
    select: {
      id: true,
      email: true,
      fullName: true,
      userRoles: {
        include: { role: { select: { name: true } } },
      },
      _count: { select: { sessions: true } },
    },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      roles: u.userRoles.map((ur) => ur.role.name),
      activeSessions: u._count.sessions,
    })),
  });
}

export async function POST(request: Request) {
  const caller = await getAuthenticatedCaller();
  if (!caller) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPermission(caller, "manage_roles")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = RoleMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid input." },
      { status: 400 }
    );
  }

  const { userId, roleName, action } = parsed.data;
  const role = await prisma.role.findUnique({ where: { name: roleName } });
  if (!role) {
    return NextResponse.json({ error: "Role not found." }, { status: 404 });
  }

  const timestamp = new Date().toISOString();

  if (action === "assign") {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      update: {},
      create: { userId, roleId: role.id },
    });
  } else {
    await prisma.userRole.deleteMany({
      where: { userId, roleId: role.id },
    });
  }

  return NextResponse.json({
    ok: true,
    action,
    userId,
    roleName,
    timestamp,
  });
}
