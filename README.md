# Proudly Tutors Answer Desk (Brief 1: Authorization Inside Retrieval)

> Stage 2 initial draft — written before implementation to lock scope. This README will be rewritten to the seven-section specification once measurements and deployment are complete.

## What This Is
An internal and customer answer desk for **Proudly Tutors** (1:1 online tutoring for UK and US learners) where role-based permission filtering runs **inside the PostgreSQL + pgvector retrieval query** rather than after retrieval in application code.

## The Engineering Problem
- Three distinct roles (`parent_student`, `tutor`, `admin`) query the same knowledge base of operational policies, schedules, fees, and internal rules.
- Restricted chunks must never be retrieved or placed into an LLM prompt for an unauthorized caller.
- Refusals must not confirm that restricted information exists.
- Role revocation must take effect on the very next request via live server-side RBAC lookups, not at session expiry.

## Planned Stack
- **Runtime & Framework:** Node.js + TypeScript (Next.js)
- **Database & Vector Search:** PostgreSQL + `pgvector` + Prisma
- **AI (Free Tier):** Google AI Studio Gemini (embeddings + generation)
- **Hosting:** Vercel + hosted `pgvector` PostgreSQL
