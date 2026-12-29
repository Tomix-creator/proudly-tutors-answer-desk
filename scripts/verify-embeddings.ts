import "dotenv/config";
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, embedText } from "../lib/embeddings";

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

async function main() {
  console.log(`Verifying Gemini embeddings (${EMBEDDING_MODEL}, target dim=${EMBEDDING_DIMENSIONS})...`);

  const doc = "[Permanent Google Meet Links] Each Proudly Tutors student receives one permanent Google Meet link for all weekly classes.";
  const relatedQuery = "Does my child use the same Google Meet link every week?";
  const unrelatedQuery = "How do I change a flat car tyre in the rain?";

  const [docVec, relVec, unrelVec] = await Promise.all([
    embedText(doc, "RETRIEVAL_DOCUMENT"),
    embedText(relatedQuery, "RETRIEVAL_QUERY"),
    embedText(unrelatedQuery, "RETRIEVAL_QUERY"),
  ]);

  const relDistance = 1 - cosineSimilarity(docVec, relVec);
  const unrelDistance = 1 - cosineSimilarity(docVec, unrelVec);

  console.log(`Document vector length:   ${docVec.length}`);
  console.log(`Related query length:     ${relVec.length}`);
  console.log(`Unrelated query length:   ${unrelVec.length}`);
  console.log(`Cosine distance (related):   ${relDistance.toFixed(4)} (smaller = closer)`);
  console.log(`Cosine distance (unrelated): ${unrelDistance.toFixed(4)}`);

  if (docVec.length !== EMBEDDING_DIMENSIONS || relVec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error("Dimension verification failed.");
  }
  if (relDistance >= unrelDistance) {
    throw new Error("Sanity check failed: related query is not closer than unrelated query.");
  }

  console.log("PASS: Embeddings verified before writing any rows to PostgreSQL.");
}

main().catch((err) => {
  console.error("Embedding verification failed:", err);
  process.exit(1);
});
