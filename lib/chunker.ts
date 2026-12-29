import type { KnowledgeCard, RoleName } from "./cards";

/**
 * Chosen character limit: 650 characters (derived for Proudly Tutors' concise
 * policy cards rather than copying the class's 1,000-character value).
 *
 * Why 650:
 * - Each card averages 750-1,150 characters (core policy + 3 customer questions).
 * - Splitting under 650 characters separates dense policy rules from the
 *   customer-worded sample questions while keeping each chunk focused on one
 *   complete thought, and prepending `[Title]` ensures no chunk loses context.
 */
export const MAX_CHUNK_CHARS = 650;

export interface CardChunk {
  cardSlug: string;
  chunkIndex: number;
  cardTitle: string;
  content: string;
  visibility: RoleName[];
}

export function chunkCard(card: KnowledgeCard, maxChars = MAX_CHUNK_CHARS): CardChunk[] {
  // Brief 1 Step 3.3: fail if any card arrives without visibility
  if (!card.visibility || card.visibility.length === 0) {
    throw new Error(`INGESTION GUARD: Cannot chunk card '${card.slug}' with empty visibility.`);
  }

  const titlePrefix = `[${card.title}]\n`;
  const budget = maxChars - titlePrefix.length;
  if (budget < 120) {
    throw new Error(`Card title too long for chunk budget (${maxChars}): ${card.title}`);
  }

  const paragraphs = card.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim()) {
      pieces.push(current.trim());
      current = "";
    }
  };

  for (const para of paragraphs) {
    if (para.length <= budget) {
      if (!current) {
        current = para;
      } else if (current.length + 2 + para.length <= budget) {
        current = `${current}\n\n${para}`;
      } else {
        flush();
        current = para;
      }
      continue;
    }

    // Long paragraph: split cleanly by sentence boundaries
    flush();
    const sentences = para.split(/(?<=[.!?])\s+/);
    for (const sentence of sentences) {
      if (sentence.length > budget) {
        flush();
        for (let i = 0; i < sentence.length; i += budget) {
          pieces.push(sentence.slice(i, i + budget).trim());
        }
      } else if (!current) {
        current = sentence;
      } else if (current.length + 1 + sentence.length <= budget) {
        current = `${current} ${sentence}`;
      } else {
        flush();
        current = sentence;
      }
    }
    flush();
  }
  flush();

  return pieces.map((text, idx) => {
    const content = `${titlePrefix}${text}`;
    if (!card.visibility || card.visibility.length === 0) {
      throw new Error(`INGESTION GUARD: Chunk ${idx} of '${card.slug}' has no visibility.`);
    }
    return {
      cardSlug: card.slug,
      chunkIndex: idx,
      cardTitle: card.title,
      content,
      visibility: [...card.visibility],
    };
  });
}
