import "dotenv/config";
import { embedText, toPgVectorLiteral } from "../lib/embeddings";
import { DISTANCE_THRESHOLD, TOP_K } from "../lib/retrieval";
import { prisma } from "../lib/prisma";

async function runExplain(label: string, vectorLiteral: string, forceIndex = false) {
  console.log(`\n=== ${label} ===`);
  const rows = await prisma.$transaction(async (tx) => {
    if (forceIndex) {
      await tx.$executeRawUnsafe(`SET LOCAL enable_seqscan = off`);
      await tx.$executeRawUnsafe(`SET LOCAL hnsw.iterative_scan = relaxed_order`);
    }
    return tx.$queryRawUnsafe<Array<{ "QUERY PLAN": string }>>(
      `EXPLAIN (ANALYZE, BUFFERS)
       SELECT
         c.id,
         c.card_id,
         c.card_title,
         c.visibility,
         (c.embedding <=> $1::vector(768))::float8 AS distance
       FROM chunks c
       WHERE c.embedding IS NOT NULL
         AND c.visibility && $2::text[]
         AND (c.embedding <=> $1::vector(768)) <= $3
       ORDER BY c.embedding <=> $1::vector(768) ASC
       LIMIT $4`,
      vectorLiteral,
      ["tutor"],
      DISTANCE_THRESHOLD,
      TOP_K
    );
  });

  for (const r of rows) {
    console.log(r["QUERY PLAN"]);
  }
}

async function main() {
  const mode = process.argv[2] || "before";
  const question = "How much does Proudly Tutors pay tutors per class?";
  const vec = await embedText(question, "RETRIEVAL_QUERY");
  const vectorLiteral = toPgVectorLiteral(vec);

  console.log(`Query: "${question}" | roles=['tutor'] | threshold=${DISTANCE_THRESHOLD} | topK=${TOP_K}`);
  await runExplain(`EXPLAIN ANALYZE (${mode} index — default planner)`, vectorLiteral, false);

  if (mode === "after") {
    await runExplain(
      "EXPLAIN ANALYZE (after index — enable_seqscan=off + hnsw.iterative_scan=relaxed_order, simulating 4,000+ rows)",
      vectorLiteral,
      true
    );
  }
}

main()
  .catch((err) => {
    console.error("Query plan failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
