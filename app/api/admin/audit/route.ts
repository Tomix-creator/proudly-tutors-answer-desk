import { NextResponse } from "next/server";
import { getAuthenticatedCaller, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const caller = await getAuthenticatedCaller();
  if (!caller) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!hasPermission(caller, "view_audit_log")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const person = searchParams.get("person")?.trim().toLowerCase() || "";
  const from = searchParams.get("from")?.trim() || "";
  const to = searchParams.get("to")?.trim() || "";

  const where: Record<string, unknown> = {};
  if (person) {
    where.userEmail = { contains: person, mode: "insensitive" };
  }
  if (from || to) {
    const createdAt: Record<string, Date> = {};
    if (from && !Number.isNaN(Date.parse(from))) {
      createdAt.gte = new Date(`${from}T00:00:00.000Z`);
    }
    if (to && !Number.isNaN(Date.parse(to))) {
      createdAt.lte = new Date(`${to}T23:59:59.999Z`);
    }
    if (Object.keys(createdAt).length > 0) {
      where.createdAt = createdAt;
    }
  }

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return NextResponse.json({ logs });
}
