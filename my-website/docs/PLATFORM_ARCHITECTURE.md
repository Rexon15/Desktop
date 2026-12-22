# Starlight Online Tuition: Platform Architecture

## Architecture

```text
Browser
  ├─ Static, accessible site modules (navigation, booking, demo classroom, Lumina)
  ├─ Supabase Auth for identity
  └─ Supabase Edge Functions
       ├─ Booking intake → Supabase Postgres
       ├─ Lumina → OpenAI embeddings/chat → published curriculum documents in pgvector
       ├─ Checkout creation → Stripe Checkout
       ├─ Stripe-signed webhook → payment and credit ledger transaction
       └─ LiveKit token → participant-authorized LiveKit room when provider keys are configured

Supabase Postgres
  ├─ Row-level security for user-facing records
  ├─ Service-role access only inside trusted Edge Functions
  └─ Audit, consent, rate-limit, and payment-event records
```

The website remains statically hostable. Browser code uses only the Supabase publishable key. Service-role, Stripe, LiveKit, rate-limit, and AI credentials belong in the Edge Function secret store, never in the browser or repository.

## Data model

| Entity | Purpose and relationships |
| --- | --- |
| `auth.users` | Supabase-managed credentials and identity. |
| `profiles` | One-to-one user profile with a server-controlled `student`, `guardian`, `tutor`, or `admin` role. New auth users receive a student profile by default. |
| `guardian_relationships` | Guardian-to-student link, consent status, version, timestamp, and verifier. |
| `tutor_profiles` | Tutor subjects, biography, and verification metadata. |
| `availability_slots` | Tutor availability in UTC instants with its source timezone and optional recurrence rule. |
| `bookings` | Trial/lesson request, contact and consent records, curriculum selection, requested timezone, and eventual student/tutor assignment. |
| `sessions` | A scheduled lesson linked one-to-one to a booking, with LiveKit room, lifecycle timestamps, and recording state. |
| `session_participants` | Authorized user/role membership for a session; used to gate LiveKit tokens. |
| `lesson_notes` | Session notes authored by a participant, private by default or explicitly shared with session participants. |
| `session_recording_consents` | Per-participant recording consent and revocation timestamps. |
| `credit_packages` | Server-configured package prices and lesson-credit quantities. Packages are inactive until configured and published. |
| `payments` | Checkout payer, beneficiary student, package, expected amount/currency, Stripe identifiers, status, and unique request idempotency key. |
| `stripe_webhook_events` | Stripe event IDs processed once by the transactional webhook RPCs. |
| `credit_ledger` | Append-only positive purchases and negative refunds/disputes, linked to a student and optionally a booking/payment. |
| `assignments`, `assignment_submissions` | Tutor-created work, student responses, scoring, and feedback. |
| `moderation_reports`, `audit_events` | Safeguarding reports and administrative audit trail. |
| `lumina_documents` | Vetted curriculum content, source metadata, publication state, and 1536-dimension embeddings. |
| `api_rate_limits` | HMAC-digested request counters; raw IP addresses are not stored. |

Credit balance is derived from the sum of ledger entries, not a mutable balance field. Stripe payment completion and its credit grant are committed together. Refund events are applied against the cumulative refunded amount to avoid revoking credits twice when Stripe emits multiple updates.

## Delivery status

### Phase 1 — Quick fixes

- Responsive navigation, skip-to-content behavior, safe-area-aware floating widgets, and a collapsible Lumina panel.
- Booking form validation, timezone detection, consent, idempotent API submission, and explicit success/error states.
- Clear classroom demo labeling, local notes/timer persistence, and expanded practice questions.
- Organization/Course/FAQ structured data, corrected brand copy, and a configurable announcement window.
- Lumina remains usable without signing in; the UI discloses AI-provider processing and falls back to a local helper.

### Phase 2 — Core booking and classroom

- Booking intake, rate limits, consent fields, and idempotency are implemented as a Supabase Edge Function and schema.
- Stripe Checkout creation and signed webhook handling are implemented, including transactional credit grants and refund/dispute adjustments. The checkout UI, production package catalog, Stripe configuration, and live payment verification are not yet deployed.
- LiveKit participant token issuance is implemented. The classroom preview remains a local demo; room provisioning, live joining, synchronized whiteboard, attendance, and recording controls are not included.
- Scheduling, calendar sync, recurring lessons, cancellation policies, and production tutor matching remain outstanding.

### Phase 3 — Scale, AI, and compliance

- Lumina has a rate-limited retrieval-backed Edge Function and student scaffolding instructions. It needs reviewed curriculum documents, privacy/retention review, and production evaluation before being represented as a verified learning service.
- The schema includes role, guardian-consent, moderation, assignment, and audit foundations. Role dashboards, MFA enforcement, guardian workflows, safeguarding operations, and admin tools are not complete.
- Analytics, Sentry/error reporting, invoices, tutor payouts, broader payment/dispute operations, E2E automation, and operational runbooks remain outstanding.

## Deployment and configuration checklist

1. Review and apply `202612220001_platform_core.sql` in a disposable Supabase project first; confirm the project's pgvector extension schema and PostgreSQL function signatures.
2. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`, and `RATE_LIMIT_SECRET` as Edge Function secrets.
3. Configure `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Register the `stripe-webhook` endpoint for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, and `charge.dispute.created`.
4. Insert and verify the `credit_packages` catalog before enabling checkout. Keep packages inactive until amount, currency, lesson quantity, terms, and tax handling are approved.
5. Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`; implement and validate room provisioning and the real session UI before describing lessons as live.
6. Configure `OPENAI_API_KEY` and, optionally, `LUMINA_MODEL`; load only approved curriculum material into `lumina_documents` and review provider retention/child-privacy terms.
7. Deploy Edge Functions, configure the exact production and preview origins, then test booking, retry/idempotency behavior, payment success/refund/dispute, unauthorized session access, and rate limits in staging.
8. Replace or verify the canonical site hostname, add privacy/guardian-consent and payment terms, and obtain the appropriate legal and safeguarding review before launch.

No provider credentials are included here. The integrations and migration are source changes only until these checks are completed and deployed.

