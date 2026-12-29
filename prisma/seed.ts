import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "../lib/prisma";

const ROLES = [
  {
    name: "parent_student",
    description:
      "Enrolled parents, guardians, and UK/US learners asking about schedules, Google Meet setup, curricula, parent fees, and monthly reviews.",
  },
  {
    name: "tutor",
    description:
      "Active 1:1 subject tutors who need operational SOPs, GMT/BST time-zone checklists, safeguarding rules, review templates, and tutor payout rules.",
  },
  {
    name: "admin",
    description:
      "Operations staff and founder (e.g., Tolu) who manage escalations, parent fee arrears, margins, and tutor onboarding/offboarding.",
  },
] as const;

const PERMISSIONS = [
  {
    code: "read_public_policies",
    description: "Retrieve shared Google Meet, curriculum, scheduling, and holiday cards.",
  },
  {
    code: "read_parent_fees",
    description: "Retrieve parent-facing tuition package pricing and billing cards.",
  },
  {
    code: "read_tutor_ops",
    description: "Retrieve tutor payout rules, time-zone checklists, safeguarding SOPs, and review templates.",
  },
  {
    code: "read_admin_finance",
    description: "Retrieve admin-only parent arrears, margin rules, and tutor complaint/offboarding cards.",
  },
  {
    code: "view_audit_log",
    description: "View the retrieval and refusal audit log filtered by person and date.",
  },
  {
    code: "manage_roles",
    description: "Assign or revoke roles in user_roles with immediate effect.",
  },
  {
    code: "revoke_session",
    description: "Delete active sessions from the server-side sessions table.",
  },
  {
    code: "record_payment_attempt",
    description: "Create payment attempt records in money_attempts and confirmed rows in money.",
  },
] as const;

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  parent_student: ["read_public_policies", "read_parent_fees", "record_payment_attempt"],
  tutor: ["read_public_policies", "read_tutor_ops"],
  admin: [
    "read_public_policies",
    "read_parent_fees",
    "read_tutor_ops",
    "read_admin_finance",
    "view_audit_log",
    "manage_roles",
    "revoke_session",
    "record_payment_attempt",
  ],
};

async function main() {
  for (const r of ROLES) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: r,
    });
  }

  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { description: p.description },
      create: p,
    });
  }

  const allRoles = await prisma.role.findMany();
  const allPermissions = await prisma.permission.findMany();
  const roleByName = new Map(allRoles.map((r) => [r.name, r.id]));
  const permByCode = new Map(allPermissions.map((p) => [p.code, p.id]));

  for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
    const roleId = roleByName.get(roleName)!;
    for (const code of permCodes) {
      const permissionId = permByCode.get(code)!;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId } },
        update: {},
        create: { roleId, permissionId },
      });
    }
  }

  const demoPasswordHash = await bcrypt.hash("ProudlyDemo2026!", 12);

  const demoUsers = [
    {
      email: "parent@proudlytutors.demo",
      fullName: "Amaka Obi (Demo Parent)",
      roles: ["parent_student"],
    },
    {
      email: "tutor@proudlytutors.demo",
      fullName: "Chinedu Eze (Demo Tutor)",
      roles: ["tutor"],
    },
    {
      email: "admin@proudlytutors.demo",
      fullName: "Tolu Adeyemi (Demo Admin)",
      roles: ["admin"],
    },
    {
      email: "lead@proudlytutors.demo",
      fullName: "Sade Bello (Lead Tutor & Admin)",
      roles: ["tutor", "admin"], // Proves a single user can hold multiple roles
    },
  ];

  for (const u of demoUsers) {
    const normalizedEmail = u.email.trim().toLowerCase();
    const user = await prisma.user.upsert({
      where: { email: normalizedEmail },
      update: { fullName: u.fullName },
      create: {
        email: normalizedEmail,
        fullName: u.fullName,
        passwordHash: demoPasswordHash,
      },
    });

    for (const roleName of u.roles) {
      const roleId = roleByName.get(roleName)!;
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        update: {},
        create: { userId: user.id, roleId },
      });
    }
  }

  const parentUser = await prisma.user.findUniqueOrThrow({
    where: { email: "parent@proudlytutors.demo" },
  });
  const tutorUser = await prisma.user.findUniqueOrThrow({
    where: { email: "tutor@proudlytutors.demo" },
  });

  await prisma.moneyAttempt.upsert({
    where: { idempotencyKey: "seed-attempt-parent-failed-001" },
    update: {},
    create: {
      userId: parentUser.id,
      kind: "tuition_payment",
      amountMinor: 14000,
      currency: "GBP",
      status: "failed",
      idempotencyKey: "seed-attempt-parent-failed-001",
      errorReason: "Bank transfer timed out before confirmation",
    },
  });

  await prisma.moneyAttempt.upsert({
    where: { idempotencyKey: "seed-attempt-parent-ok-002" },
    update: {},
    create: {
      userId: parentUser.id,
      kind: "tuition_payment",
      amountMinor: 14000,
      currency: "GBP",
      status: "succeeded",
      idempotencyKey: "seed-attempt-parent-ok-002",
    },
  });

  await prisma.money.upsert({
    where: { reference: "PT-INV-2026-0001" },
    update: {},
    create: {
      userId: parentUser.id,
      kind: "tuition_payment",
      amountMinor: 14000,
      currency: "GBP",
      status: "confirmed",
      reference: "PT-INV-2026-0001",
      description: "4-lesson GCSE Maths monthly bundle (Parent demo)",
    },
  });

  await prisma.money.upsert({
    where: { reference: "PT-PAY-2026-0001" },
    update: {},
    create: {
      userId: tutorUser.id,
      kind: "tutor_payout",
      amountMinor: 8000,
      currency: "GBP",
      status: "confirmed",
      reference: "PT-PAY-2026-0001",
      description: "Monthly tutor payout settlement (Tutor demo)",
    },
  });

  console.log("Seeded roles, permissions, role_permissions, 4 demo users, and sample money records.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
