# Roles and Visibility Matrix — Proudly Tutors (Brief 1)

Designed before writing schema or application code (Brief 1, Step 1).

## 1. The Three Roles

We use three domain-specific roles (`parent_student`, `tutor`, `admin`) stored in a real RBAC `roles` table—not a generic `user`/`admin` pair and not a plain column on `users`.

### `parent_student`
- **Who holds it in Proudly Tutors:** Enrolled parents/guardians and learners (UK KS2–A-Level, US Grades 1–12).
- **May see:** Permanent Google Meet onboarding instructions, curriculum/subject coverage, parent-facing rescheduling notice rules, UK/US time-zone awareness for families, parent fee/holiday billing policies, and how end-of-month reviews are shared.
- **May NOT see:** Tutor hourly payout rates, tutor-only operational/safeguarding SOPs, internal parent fee arrears/discount exceptions, company margins, or tutor performance/offboarding records.

### `tutor`
- **Who holds it in Proudly Tutors:** Active 1:1 subject tutors teaching Maths, English, Biology, Physics, and Chemistry via Google Meet.
- **May see:** Shared setup/curriculum/rescheduling basics, tutor payout and cancellation-compensation rules, internal GMT/BST & US DST clock-change checklist, end-of-month review writing guide, and tutor safeguarding/escalation SOPs.
- **May NOT see:** Parent package fees and custom family discounts (to keep company margins internal), parent arrears/collections notes, or admin-only tutor complaint/offboarding procedures.

### `admin`
- **Who holds it in Proudly Tutors:** Operations coordinators and the founder (e.g., Tolu, Admin).
- **May see:** Every knowledge card in the system, including admin-only financial margins, parent payment arrears/waiver policies, cover-tutor callout procedures when a tutor is unreachable, and tutor offboarding/revocation protocols.
- **May NOT see:** Nothing restricted within the knowledge base; however, if an admin's role is revoked in `user_roles`, their access must drop on the very next request.

---

## 2. Card Category → Role Visibility Mapping

> Every chunk inherits its parent card's `visibility` role list during ingestion. At least one category (`admin_finance_and_escalations`, `tutor_offboarding_and_incidents`) is exclusive to a single role (`admin`) so cross-role attack tests and immediate revocation tests prove real isolation.

| Card Category | `parent_student` | `tutor` | `admin` | Example Topics |
| --- | :---: | :---: | :---: | --- |
| `meet_and_lesson_setup` | Yes | Yes | Yes | Permanent Google Meet links, device/audio checks, joining rules |
| `curricula_and_subjects` | Yes | Yes | Yes | UK KS2–A-Level, US Grades 1–12, Maths/English/Science focus |
| `scheduling_and_rescheduling` | Yes | Yes | Yes | Flexible slot booking, notice window, missed-class escalation |
| `timezone_and_holidays` | Yes | Yes | Yes | UK GMT/BST & US DST shifts, holiday break scheduling |
| `parent_fees_and_billing` | Yes | **No** | Yes | Family lesson package pricing, holiday billing rules, payment confirmation |
| `monthly_reviews_parent` | Yes | Yes | Yes | When and how parents receive end-of-month progress reports |
| `tutor_payouts_and_ops` | **No** | Yes | Yes | Tutor hourly payout schedule, late-cancel pay rules, review writing template |
| `tutor_safeguarding_and_sop` | **No** | Yes | Yes | Safeguarding boundaries, WhatsApp-to-Admin escalation, GMT/BST tutor checklist |
| `admin_finance_and_escalations` | **No** | **No** | **Yes (Only)** | Parent arrears handling, fee waivers, company margin rules, unreachable-tutor cover |
| `tutor_offboarding_and_incidents` | **No** | **No** | **Yes (Only)** | Tutor warning thresholds, parent complaint handling, immediate access revocation |
