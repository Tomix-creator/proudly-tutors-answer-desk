import { loadAllCards } from "../lib/cards";
import { chunkCard, MAX_CHUNK_CHARS } from "../lib/chunker";

function main() {
  const cards = loadAllCards();
  let totalChunks = 0;
  let maxObserved = 0;
  const roleCounts: Record<string, number> = {
    parent_student: 0,
    tutor: 0,
    admin: 0,
  };

  for (const card of cards) {
    const chunks = chunkCard(card, MAX_CHUNK_CHARS);
    totalChunks += chunks.length;

    for (const c of chunks) {
      if (c.content.length > maxObserved) maxObserved = c.content.length;
      if (!c.content.startsWith(`[${card.title}]`)) {
        throw new Error(`Chunk missing title prefix on ${card.slug}#${c.chunkIndex}`);
      }
      if (!c.visibility || c.visibility.length === 0) {
        throw new Error(`INGESTION GUARD: Empty visibility on ${card.slug}#${c.chunkIndex}`);
      }
      for (const r of c.visibility) {
        roleCounts[r] = (roleCounts[r] ?? 0) + 1;
      }
    }
  }

  console.log(`Cards loaded:       ${cards.length}`);
  console.log(`Total chunks:       ${totalChunks}`);
  console.log(`Chunk char limit:   ${MAX_CHUNK_CHARS} (max observed: ${maxObserved})`);
  console.log(`Visibility counts:  parent_student=${roleCounts.parent_student}, tutor=${roleCounts.tutor}, admin=${roleCounts.admin}`);
  console.log("All chunks retain parent card title prefix and non-empty visibility.");
}

main();
