# Project Instructions — Proudly Tutors Answer Desk

## Propose and Stop Rule (Database Migrations)
- **Agents must NEVER run database migrations** (no `prisma migrate deploy`, `prisma migrate dev`, `prisma db push`, or destructive SQL execution).
- Agents may prepare schema changes and migration files, then **must stop** and present the exact migration command and SQL/Prisma diff to the user.
- The user reviews and runs every migration command personally and captures terminal output into `evidence/`.

## Secrets & Git Hygiene
- Never print, log, or commit `.env` or real secrets.
- Always update `.env.example` with variable names (empty values) whenever a new environment variable is introduced.
- Keep commits on feature branches and never rewrite or force-push shared history.
