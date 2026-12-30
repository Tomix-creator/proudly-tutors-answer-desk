import { prisma } from "./prisma";
import { embedText, toPgVectorLiteral } from "./embeddings";
import type { AuthenticatedCaller } from "./auth";

/**
 * Derived parameters (Rule 1.5 — NOT copied from class's 0.2 / top K = 2):
 * - DISTANCE_THRESHOLD = 0.38: Empirical embedding verification on this machine
 *   scored a direct match at 0.2552 and an unrelated query at 0.5501 using
 *   gemini-embedding-001 (768-dim L2-normalized). Copying 0.2 would reject valid
 *   matches; 0.38 sits cleanly between true matches and unrelated noise.
 * - TOP_K = 3: Allows a multi-chunk card (2 chunks) plus 1 supporting card to
 *   return together without bloating prompt tokens.
 */
export const DISTANCE_THRESHOLD = 0.38;
export const TOP_K = 3;

/**
 * Brief 1 Step 6: Non-leaking refusal string.
 * MUST be byte-for-byte identical whether nothing matched at all OR something
 * matched that the caller is not permitted to see.
 */
export const NON_LEAKING_REFUSAL = "I do not have information on that.";

export interface RetrievedChunk {
  id: number;
  cardId: number;
  cardTitle: string;
  content: string;
  visibility: string[];
  distance: number;
}

/**
 * Brief 1 Step 4: Authorization INSIDE the SQL vector search query.
 *
 * The role filter (`c.visibility && $roles::text[]`), cosine distance ordering
 * (`c.embedding <=> $queryVec::vector(768)`), threshold (`<= $threshold`), and
 * `LIMIT $topK` ALL execute inside ONE PostgreSQL query.
 *
 * No unauthorized chunk ever leaves PostgreSQL or enters application memory.
 */
export async function retrieveAuthorizedChunks(
  caller: AuthenticatedCaller,
  question: string,
  options?: { threshold?: number; topK?: number }
): Promise<RetrievedChunk[]> {
  const threshold = options?.threshold ?? DISTANCE_THRESHOLD;
  const topK = options?.topK ?? TOP_K;

  // Caller with zero active roles (e.g. immediately after role revocation)
  // can retrieve nothing—return empty before even querying chunks.
  if (!caller.roles || caller.roles.length === 0) {
    return [];
  }

  const queryVec = await embedText(question, "RETRIEVAL_QUERY");
  const vectorLiteral = toPgVectorLiteral(queryVec);

  const rows = await prisma.$queryRaw<RetrievedChunk[]>`
    SELECT
      c.id,
      c.card_id AS "cardId",
      c.card_title AS "cardTitle",
      c.content,
      c.visibility,
      (c.embedding <=> ${vectorLiteral}::vector(768))::float8 AS distance
    FROM chunks c
    WHERE c.embedding IS NOT NULL
      AND c.visibility && ${caller.roles}::text[]
      AND (c.embedding <=> ${vectorLiteral}::vector(768)) <= ${threshold}
    ORDER BY c.embedding <=> ${vectorLiteral}::vector(768) ASC
    LIMIT ${topK}
  `;

  return rows;
}

/**
 * Brief 1 Step 7: Logs EVERY question AND EVERY refusal to `audit_logs`.
 */
export async function recordAuditLog(params: {
  caller: AuthenticatedCaller;
  questionText: string;
  outcome: "answered" | "refused";
  chunks: RetrievedChunk[];
}): Promise<number> {
  const row = await prisma.auditLog.create({
    data: {
      userId: params.caller.userId,
      userEmail: params.caller.email,
      rolesSnapshot: params.caller.roles,
      questionText: params.questionText,
      outcome: params.outcome,
      chunkIds: params.chunks.map((c) => c.id),
      distanceScores: params.chunks.map((c) => Number(c.distance.toFixed(6))),
    },
    select: { id: true },
  });
  return row.id;
}
