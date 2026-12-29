# Chunking, Review Intervals, and Embedding Decisions (Stage 4)

Every parameter below was chosen for Proudly Tutors' knowledge base rather than copied from class defaults (`1,000` chars, `180` days, `top K = 2`, `threshold = 0.2`).

## 1. Chunk Character Limit: `650` Characters
- **Why not `1,000`:** Proudly Tutors' single-topic policy cards average 650–900 characters including their 3 customer-worded sample questions. At `1,000` characters, almost every card collapses into one coarse chunk mixing policy text and all sample questions together.
- **Why `650`:** Paragraph-aware splitting under `650` characters keeps the core policy rule intact in chunk `0` and groups the customer-worded sample questions cleanly into chunk `1` when a card exceeds `650` characters.
- **Subject anchoring:** Every chunk begins with `[<Card Title>]` so vector search never loses the card's subject if a card splits across multiple chunks.

## 2. Visibility Inheritance & Ingestion Guard (Brief 1, Step 3)
- Every card declares an explicit non-empty `visibility` array of allowed roles (`parent_student`, `tutor`, `admin`).
- The chunker copies `visibility` onto every generated chunk.
- Both `lib/cards.ts` and `lib/chunker.ts` throw an explicit `INGESTION GUARD` error and abort ingestion if any card or chunk arrives with missing, empty, or unknown `visibility`.

## 3. Embedding Model & Dimensions: `gemini-embedding-001` at `768` Dimensions
- **Model:** Google AI Studio free-tier `gemini-embedding-001` via `@google/genai`, using `taskType: "RETRIEVAL_DOCUMENT"` for stored chunks and `taskType: "RETRIEVAL_QUERY"` for caller questions.
- **Why `768` instead of default `3,072`:** PostgreSQL `pgvector` HNSW and IVFFlat indexes on `vector` columns cap at `2,000` dimensions. Requesting `outputDimensionality: 768` via Matryoshka Representation Learning (MRL) allows native `pgvector` indexing in Brief 1 Step 5 while cutting vector storage and index RAM by 4×.
- **L2 normalization:** Because `gemini-embedding-001` vectors below `3,072` dimensions are not pre-normalized, `lib/embeddings.ts` L2-normalizes every document and query vector before storing or querying so cosine distance (`<=>`) remains mathematically consistent.

## 4. Review Intervals Derived From Tolu's Stage 1 Interview (Never `180` Days)
- `14` days: flexible weekly scheduling & rescheduling rules (change daily/weekly).
- `30` days: monthly GBP billing, tutor payouts, holiday dates, end-of-month WhatsApp PDF reviews, and revocation/replacement policies.
- `60` days: UK GMT/BST & US DST clock-change checklists and seasonal guidance.
- `90` days: UK/US curricula coverage, onboarding flow, and safeguarding standards.
- `120` days: permanent Google Meet link and device setup (rarely changes).
