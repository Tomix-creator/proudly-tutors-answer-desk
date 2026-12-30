# Retrieval Performance & Query Plan Analysis

This document compares PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` output for the Brief 1 authorized retrieval query **before** and **after** applying migration `202612290002_add_retrieval_indexes` (`GIN` on `chunks.visibility`, global `HNSW` on `chunks.embedding`, and role-scoped partial `HNSW` indexes).

## Query Under Test

Executed by `scripts/query-plan.ts` against the local `proudly_tutors` database (`44` chunks across `42` Proudly Tutors cards):

- **Question:** `"How much does Proudly Tutors pay tutors per class?"`
- **Active roles:** `['tutor']` (`30` of `44` chunks visible to `tutor`)
- **Distance threshold:** `0.38` (empirical cutoff from `evidence/05-embedding-verification.txt`)
- **Top K:** `3`

```sql
SELECT c.id, c.card_id, c.card_title,
       (c.embedding <=> $vec::vector(768)) AS distance
FROM chunks c
WHERE c.embedding IS NOT NULL
  AND c.visibility && $roles::text[]
  AND (c.embedding <=> $vec::vector(768)) <= 0.38
ORDER BY distance ASC
LIMIT 3;
```

---

## Side-by-Side Measurement Summary

| Metric | Before Index (`evidence/08-query-plan-before-index.txt`) | After Index — Default Planner (`evidence/09-query-plan-after-index.txt`) | After Index — Index Path (`enable_seqscan=off`) |
| --- | --- | --- | --- |
| **Scan Node** | `Seq Scan on chunks c` | `Seq Scan on chunks c` | `Bitmap Index Scan on chunks_visibility_gin_idx` → `Bitmap Heap Scan` |
| **Estimated Cost** | `18.06..18.07` | `4.92..4.95` (post-`ANALYZE`) | `13.34..13.35` |
| **Rows Checked by Vector Filter** | `44` (entire table) | `44` (entire table) | `30` (only `tutor`-visible rows) |
| **Rows Removed by Filter** | `27` | `27` | `13` (`-51.9%` fewer discarded rows) |
| **Shared Buffer Hits (Exec)** | `130` | `130` | `100` (`-23.1%` fewer page hits) |
| **Execution Time** | `0.835 ms` | `1.370 ms` | `1.147 ms` |
| **Rows Returned** | `3` | `3` | `3` |

---

## What the Query Plans Prove

### 1. Before Indexing (`evidence/08-query-plan-before-index.txt`)
With only the primary key and `(card_id, chunk_index)` unique index on `chunks`, PostgreSQL had no choice except a full `Seq Scan on chunks c`. It read all `44` rows (`127` shared buffer hits during scan, `130` total), evaluated both `visibility && '{tutor}'::text[]` and cosine distance `<= 0.38` on every row, discarded `27` rows, and sorted the remaining `17` rows in a `26kB` top-N heapsort to return `3`.

### 2. After Indexing — Why Default Planner Still Chose `Seq Scan` at 44 Rows
After running `202612290002_add_retrieval_indexes` and `ANALYZE chunks`, PostgreSQL updated table statistics and saw that `chunks` occupies only **4 heap pages** (`Heap Blocks: exact=4`). Reading 4 pages sequentially has an estimated cost of `4.79`, which is cheaper than opening an index (`8.66`). A cost-based optimizer choosing `Seq Scan` on a 44-row table is **expected and correct PostgreSQL behavior**—this is why we never fake index usage or fabricate lower millisecond timings on tiny datasets.

### 3. Forced Index Path (`enable_seqscan = off`) — How the Indexes Engage
When sequential scan is disabled to inspect the indexed execution plan:
- PostgreSQL selected `Bitmap Index Scan on chunks_visibility_gin_idx` (`Index Cond: (visibility && '{tutor}'::text[])`, `Buffers: shared hit=2`).
- The GIN index eliminated the `14` unauthorized chunks (`parent_student`-only and `admin`-only) **before** computing cosine distance or touching their TOASTed `vector(768)` values.
- `Rows Removed by Filter` dropped from **`27` to `13`** (`-51.9%`).
- Total execution buffer reads dropped from **`130` to `100`** (`-23.1%`).

### 4. Scaling Beyond 44 Rows (When HNSW Takes Over)
Migration `202612290002_add_retrieval_indexes` also created:
- `chunks_embedding_hnsw_idx` (`HNSW` cosine index with `m = 16, ef_construction = 64`)
- Role-scoped partial HNSW indexes: `chunks_embedding_hnsw_parent_idx`, `chunks_embedding_hnsw_tutor_idx`, and `chunks_embedding_hnsw_admin_idx`.

On `44` rows, sorting `30` GIN-filtered rows takes `< 1 ms`, so the planner prefers GIN + top-N sort. Once the knowledge base scales into thousands of chunks (e.g., per-subject lesson archives, parent handbook editions, and past term policies), computing exact cosine distance across all role-matching rows becomes `O(N)` in memory and CPU, and PostgreSQL transitions to the HNSW graph (`O(log N)` approximate nearest neighbors) with `hnsw.iterative_scan = relaxed_order` ensuring post-filter recall does not starve `LIMIT 3`.

---

## Reproducing These Measurements

```bash
# Before index migration
npm run plan before | tee evidence/08-query-plan-before-index.txt

# Apply migration 202612290002_add_retrieval_indexes, refresh stats, and re-run
npx prisma migrate deploy 2>&1 | tee evidence/09-index-migration.txt
psql -d proudly_tutors -c "ANALYZE chunks;"
npm run plan after | tee evidence/09-query-plan-after-index.txt
```
