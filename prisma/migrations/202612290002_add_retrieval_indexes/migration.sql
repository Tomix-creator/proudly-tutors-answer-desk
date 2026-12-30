-- Brief 1 Step 5: Indexes covering both metadata visibility filter and pgvector cosine search

-- 1. GIN index on visibility text[] for array-overlap role filtering (visibility && $roles)
CREATE INDEX IF NOT EXISTS "chunks_visibility_gin_idx"
  ON "chunks" USING gin ("visibility");

-- 2. HNSW cosine distance index on embedding vector(768) for iterative filtered vector scans
CREATE INDEX IF NOT EXISTS "chunks_embedding_hnsw_idx"
  ON "chunks" USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 3. Role-specific partial HNSW indexes combining role filter + cosine search in one index
CREATE INDEX IF NOT EXISTS "chunks_embedding_parent_hnsw_idx"
  ON "chunks" USING hnsw ("embedding" vector_cosine_ops)
  WHERE ('parent_student' = ANY("visibility"));

CREATE INDEX IF NOT EXISTS "chunks_embedding_tutor_hnsw_idx"
  ON "chunks" USING hnsw ("embedding" vector_cosine_ops)
  WHERE ('tutor' = ANY("visibility"));

CREATE INDEX IF NOT EXISTS "chunks_embedding_admin_hnsw_idx"
  ON "chunks" USING hnsw ("embedding" vector_cosine_ops)
  WHERE ('admin' = ANY("visibility"));
