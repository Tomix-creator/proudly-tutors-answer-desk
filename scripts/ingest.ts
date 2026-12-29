import "dotenv/config";
import { loadAllCards } from "../lib/cards";
import { chunkCard, MAX_CHUNK_CHARS } from "../lib/chunker";
import { embedText, toPgVectorLiteral } from "../lib/embeddings";
import { prisma } from "../lib/prisma";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const cards = loadAllCards();
  if (cards.length < 40) {
    throw new Error(`Brief 1 requires at least 40 cards; found ${cards.length}.`);
  }

  let totalChunks = 0;
  let embeddingCalls = 0;

  console.log(`Starting ingestion for ${cards.length} cards (chunk limit=${MAX_CHUNK_CHARS} chars)...`);

  for (const card of cards) {
    const chunks = chunkCard(card, MAX_CHUNK_CHARS);

    // Pre-compute embeddings before opening the DB write transaction
    const embeddedChunks: Array<{
      chunkIndex: number;
      cardTitle: string;
      content: string;
      visibility: string[];
      vectorLiteral: string;
    }> = [];

    for (const chunk of chunks) {
      if (!chunk.visibility || chunk.visibility.length === 0) {
        throw new Error(`INGESTION GUARD: Refusing chunk ${card.slug}#${chunk.chunkIndex} with empty visibility.`);
      }
      const vec = await embedText(chunk.content, "RETRIEVAL_DOCUMENT");
      embeddingCalls += 1;
      embeddedChunks.push({
        chunkIndex: chunk.chunkIndex,
        cardTitle: chunk.cardTitle,
        content: chunk.content,
        visibility: chunk.visibility,
        vectorLiteral: toPgVectorLiteral(vec),
      });
      // Gentle pacing for Google AI Studio free tier rate limits
      await sleep(120);
    }

    await prisma.$transaction(async (tx) => {
      const savedCard = await tx.card.upsert({
        where: { slug: card.slug },
        update: {
          title: card.title,
          category: card.category,
          ownerName: card.owner,
          reviewIntervalDays: card.reviewIntervalDays,
          sourceUpdatedAt: new Date(card.updatedAt),
          visibility: card.visibility,
          body: card.body,
        },
        create: {
          slug: card.slug,
          title: card.title,
          category: card.category,
          ownerName: card.owner,
          reviewIntervalDays: card.reviewIntervalDays,
          sourceUpdatedAt: new Date(card.updatedAt),
          visibility: card.visibility,
          body: card.body,
        },
      });

      await tx.chunk.deleteMany({ where: { cardId: savedCard.id } });

      for (const ch of embeddedChunks) {
        await tx.$executeRaw`
          INSERT INTO chunks (card_id, chunk_index, card_title, content, visibility, embedding)
          VALUES (
            ${savedCard.id},
            ${ch.chunkIndex},
            ${ch.cardTitle},
            ${ch.content},
            ${ch.visibility}::text[],
            ${ch.vectorLiteral}::vector(768)
          )
        `;
      }
    });

    totalChunks += embeddedChunks.length;
    console.log(`  [${card.slug}] ${embeddedChunks.length} chunk(s) -> visibility=${JSON.stringify(card.visibility)}`);
  }

  console.log(`\nIngestion complete: ${cards.length} cards, ${totalChunks} chunks, ${embeddingCalls} embedding calls.`);
}

main()
  .catch((err) => {
    console.error("Ingestion failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
