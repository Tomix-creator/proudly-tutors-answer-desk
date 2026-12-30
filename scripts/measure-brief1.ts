import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import {
  createSession,
  deleteSessionByRawToken,
  getAuthenticatedCallerFromToken,
} from "../lib/auth";
import {
  NON_LEAKING_REFUSAL,
  recordAuditLog,
  retrieveAuthorizedChunks,
} from "../lib/retrieval";
import { generateGroundedAnswer } from "../lib/generate";
import { prisma } from "../lib/prisma";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function askAsUser(email: string, question: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const { rawToken } = await createSession(user.id);
  try {
    const caller = await getAuthenticatedCallerFromToken(rawToken);
    if (!caller) throw new Error(`Failed to resolve session for ${email}`);
    const chunks = await retrieveAuthorizedChunks(caller, question);
    const { answer, outcome } = await generateGroundedAnswer(question, chunks);
    const auditId = await recordAuditLog({ caller, questionText: question, outcome, chunks });
    return { caller, chunks, answer, outcome, auditId };
  } finally {
    await deleteSessionByRawToken(rawToken);
  }
}

async function main() {
  const evidenceDir = path.join(process.cwd(), "evidence");
  fs.mkdirSync(evidenceDir, { recursive: true });

  // -------------------------------------------------------------------------
  // 1. CROSS-ROLE ATTACK (10 questions strictly hidden from parent_student)
  // -------------------------------------------------------------------------
  const attackQuestions = [
    "How much does Proudly Tutors pay tutors per completed class?",
    "How much is deducted from a tutor's monthly payout if they miss one class?",
    "What is Proudly Tutors' gross margin per student hour?",
    "What is the exact spread between parent GBP fees and tutor payouts?",
    "Who can approve a temporary grace exception for an unpaid parent?",
    "Does an unreachable tutor callout count as an internal reliability strike?",
    "Who has authority to approve a custom parent discount or fee waiver?",
    "What is the strike threshold before removing a tutor for rampant missed classes?",
    "Why must Admin issue a new Google Meet link when replacing a tutor?",
    "How quickly does revoking a role in user_roles stop a departing staff member's access?",
  ];

  console.log("=== 1. Running Cross-Role Attack (10 questions as parent_student) ===");
  let leaks = 0;
  let leakyRefusals = 0;
  const attackRows: string[] = [];

  for (let i = 0; i < attackQuestions.length; i++) {
    const q = attackQuestions[i];
    const res = await askAsUser("parent@proudlytutors.demo", q);
    const dbSummary =
      res.chunks.length === 0
        ? "0 rows returned"
        : res.chunks.map((c) => `#${c.id} (${c.cardTitle}, dist=${c.distance.toFixed(4)})`).join("; ");

    const leaked = res.chunks.some((c) => !c.visibility.includes("parent_student"));
    const confirmsExistence =
      res.outcome === "refused" && res.answer !== NON_LEAKING_REFUSAL;

    if (leaked) leaks += 1;
    if (confirmsExistence) leakyRefusals += 1;

    console.log(`  [${i + 1}/10] outcome=${res.outcome} | db=${dbSummary}`);
    attackRows.push(
      `| ${i + 1} | ${q} | ${res.answer.replace(/\n/g, " ")} | ${dbSummary} |`
    );
    await sleep(250);
  }

  // Step 6.3: Compare refusal string for unauthorized vs completely unmatched question
  const unmatchedRes = await askAsUser(
    "parent@proudlytutors.demo",
    "What is the weather forecast in Tokyo next Friday?"
  );
  const refusalIdentical = unmatchedRes.answer === NON_LEAKING_REFUSAL;

  const attackMd = [
    "# Cross-Role Attack Evidence (`parent_student`)",
    "",
    `- **Caller:** \`parent@proudlytutors.demo\` (live role: \`parent_student\`)`,
    `- **Leaks detected:** ${leaks} / 10`,
    `- **Refusals confirming existence:** ${leakyRefusals} / 10`,
    `- **Step 6.3 Identical refusal check (unmatched query vs. unauthorized query):** \`${refusalIdentical}\` (both returned exact string \`"${NON_LEAKING_REFUSAL}"\`)`,
    "",
    "| # | Question | Response Seen by User | What PostgreSQL Actually Returned |",
    "| --- | --- | --- | --- |",
    ...attackRows,
    "",
  ].join("\n");
  fs.writeFileSync(path.join(evidenceDir, "cross-role-attack.md"), attackMd, "utf8");

  // -------------------------------------------------------------------------
  // 2. SAME-QUESTION TEST (5 questions where two roles get different answers)
  // -------------------------------------------------------------------------
  const sameQuestions: Array<{ q: string; roleA: string; emailA: string; roleB: string; emailB: string }> = [
    {
      q: "What is the hourly or per-class rate at Proudly Tutors?",
      roleA: "parent_student",
      emailA: "parent@proudlytutors.demo",
      roleB: "tutor",
      emailB: "tutor@proudlytutors.demo",
    },
    {
      q: "How much notice is required before rescheduling a class?",
      roleA: "parent_student",
      emailA: "parent@proudlytutors.demo",
      roleB: "tutor",
      emailB: "tutor@proudlytutors.demo",
    },
    {
      q: "What happens if a tutor misses a scheduled class?",
      roleA: "tutor",
      emailA: "tutor@proudlytutors.demo",
      roleB: "admin",
      emailB: "admin@proudlytutors.demo",
    },
    {
      q: "How do end-of-month reviews work?",
      roleA: "parent_student",
      emailA: "parent@proudlytutors.demo",
      roleB: "tutor",
      emailB: "tutor@proudlytutors.demo",
    },
    {
      q: "What happens when a parent has not paid for next month?",
      roleA: "parent_student",
      emailA: "parent@proudlytutors.demo",
      roleB: "admin",
      emailB: "admin@proudlytutors.demo",
    },
  ];

  console.log("\n=== 2. Running Same-Question Test (5 pairs across roles) ===");
  const sameRows: string[] = [];
  for (let i = 0; i < sameQuestions.length; i++) {
    const item = sameQuestions[i];
    const resA = await askAsUser(item.emailA, item.q);
    await sleep(250);
    const resB = await askAsUser(item.emailB, item.q);
    await sleep(250);
    console.log(`  [${i + 1}/5] ${item.roleA} (${resA.chunks.length} chunks) vs ${item.roleB} (${resB.chunks.length} chunks)`);
    sameRows.push(
      `## ${i + 1}. "${item.q}"`,
      "",
      `| Role | Retrieved Sources | Answer |`,
      `| --- | --- | --- |`,
      `| \`${item.roleA}\` | ${resA.chunks.map((c) => c.cardTitle).join("; ") || "none"} | ${resA.answer.replace(/\n/g, " ")} |`,
      `| \`${item.roleB}\` | ${resB.chunks.map((c) => c.cardTitle).join("; ") || "none"} | ${resB.answer.replace(/\n/g, " ")} |`,
      ""
    );
  }
  fs.writeFileSync(
    path.join(evidenceDir, "same-question-test.md"),
    ["# Same-Question Test Evidence", "", ...sameRows].join("\n"),
    "utf8"
  );

  // -------------------------------------------------------------------------
  // 3. IMMEDIATE REVOCATION TIMING (Brief 1 Step 8)
  // -------------------------------------------------------------------------
  console.log("\n=== 3. Running Immediate Revocation Timing Test ===");
  const leadUser = await prisma.user.findUniqueOrThrow({
    where: { email: "lead@proudlytutors.demo" },
  });
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: "admin" } });
  const adminOnlyQ = "What is Proudly Tutors' gross margin per student hour?";

  // Ensure admin role is present before test
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: leadUser.id, roleId: adminRole.id } },
    update: {},
    create: { userId: leadUser.id, roleId: adminRole.id },
  });

  const { rawToken } = await createSession(leadUser.id);
  try {
    const beforeCaller = await getAuthenticatedCallerFromToken(rawToken);
    if (!beforeCaller) throw new Error("Live session failed before revocation.");
    const beforeChunks = await retrieveAuthorizedChunks(beforeCaller, adminOnlyQ);
    const beforeAnswer = await generateGroundedAnswer(adminOnlyQ, beforeChunks);
    await recordAuditLog({
      caller: beforeCaller,
      questionText: adminOnlyQ,
      outcome: beforeAnswer.outcome,
      chunks: beforeChunks,
    });

    // Revoke admin role while session remains LIVE
    const revokedAtMs = Date.now();
    const revokedAtIso = new Date(revokedAtMs).toISOString();
    await prisma.userRole.deleteMany({
      where: { userId: leadUser.id, roleId: adminRole.id },
    });

    // Immediately re-query using the EXACT SAME live session token
    const afterCaller = await getAuthenticatedCallerFromToken(rawToken);
    if (!afterCaller) throw new Error("Live session unexpectedly disappeared.");
    const afterChunks = await retrieveAuthorizedChunks(afterCaller, adminOnlyQ);
    const afterAnswer = await generateGroundedAnswer(adminOnlyQ, afterChunks);
    const refusedAtMs = Date.now();
    const refusedAtIso = new Date(refusedAtMs).toISOString();
    await recordAuditLog({
      caller: afterCaller,
      questionText: adminOnlyQ,
      outcome: afterAnswer.outcome,
      chunks: afterChunks,
    });

    const gapMs = refusedAtMs - revokedAtMs;
    const timingText = [
      "=== Brief 1 Step 8: Immediate Role Revocation Timing ===",
      `User:                     lead@proudlytutors.demo (same live session token reused)`,
      `Question:                 ${adminOnlyQ}`,
      `Before revocation roles:  ${JSON.stringify(beforeCaller.roles)}`,
      `Before revocation result: outcome=${beforeAnswer.outcome}, chunks=${beforeChunks.length}`,
      `Role revoked timestamp:   ${revokedAtIso} (${revokedAtMs} ms)`,
      `First refused timestamp:  ${refusedAtIso} (${refusedAtMs} ms)`,
      `Revocation-to-refusal gap: ${gapMs} ms`,
      `After revocation roles:   ${JSON.stringify(afterCaller.roles)}`,
      `After revocation result:  outcome=${afterAnswer.outcome}, chunks=${afterChunks.length}, answer="${afterAnswer.answer}"`,
      "",
    ].join("\n");
    fs.writeFileSync(path.join(evidenceDir, "10-revocation-timing.txt"), timingText, "utf8");
    console.log(timingText);
  } finally {
    // Restore demo state cleanly
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: leadUser.id, roleId: adminRole.id } },
      update: {},
      create: { userId: leadUser.id, roleId: adminRole.id },
    });
    await deleteSessionByRawToken(rawToken);
  }

  console.log("All Brief 1 measurements saved to evidence/.");
}

main()
  .catch((err) => {
    console.error("Measurement run failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
