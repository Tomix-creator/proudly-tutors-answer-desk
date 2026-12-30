import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedCaller } from "@/lib/auth";
import { recordAuditLog, retrieveAuthorizedChunks } from "@/lib/retrieval";
import { generateGroundedAnswer } from "@/lib/generate";

const AskSchema = z.object({
  question: z.string().trim().min(3, "Question must be at least 3 characters.").max(600),
});

export async function POST(request: Request) {
  // Identity and live roles ALWAYS come from the server-side session, NEVER from the body.
  const caller = await getAuthenticatedCaller();
  if (!caller) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid question." },
      { status: 400 }
    );
  }

  const question = parsed.data.question;

  // Brief 1 Step 4: permission check runs inside the SQL vector query
  const chunks = await retrieveAuthorizedChunks(caller, question);

  // Brief 1 Step 6: identical non-leaking refusal if 0 authorized chunks
  const { answer, outcome } = await generateGroundedAnswer(question, chunks);

  // Brief 1 Step 7: log every question AND every refusal
  const auditId = await recordAuditLog({
    caller,
    questionText: question,
    outcome,
    chunks,
  });

  return NextResponse.json({
    answer,
    outcome,
    auditId,
    timestamp: new Date().toISOString(),
    rolesUsed: caller.roles,
    sources: chunks.map((c) => ({
      chunkId: c.id,
      cardId: c.cardId,
      cardTitle: c.cardTitle,
      distance: Number(c.distance.toFixed(4)),
    })),
  });
}
