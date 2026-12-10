# MOSAIC Community Toolkit

> Open-source infrastructure, interactive AI fine-tuning workshops, and developer tooling for the MOSAIC community.

## Architecture & Discovery Pipeline

```mermaid
flowchart LR
    A[instances/*/sources.json] --> B{Fail-Closed Budget Guard<br/>credit-ledger.json <= 35/wk}
    B -->|Allowed| C[Firecrawl v2/scrape<br/>Markdown Extraction]
    B -->|Blocked| X[Safe Exit: 0 Credits Spent]
    C --> D[Gemini Flash-Lite<br/>Structured JSON Extraction]
    D --> E[data/pending/<br/>status: pending-review]
    E --> F[Human Maintainer Review<br/>+ provenanceLog Audit]
    F --> G[data/published/<br/>status: active]
    G --> H[AJV Schema Validation & CI<br/>76 Automated Tests]
    H --> I[Public Corkboard UI<br/>Discover · Participate · Explore]
```

## Live Impact & Engineering Scorecard
* **37 Published Corkboard Records (`instances/cnmid`):** Verified regional meetups, MidwestCon & AWS Community Day talks, AI/cloud courses, and open-source builders' resources.
* **66-Resource 2026 Student Perks Directory:** Curated across 8 technical categories for university builders and hackathon participants.
* **76 Automated Contract & Unit Tests:** Covering Draft-07 event/speaker schemas, rolling 7-day budget enforcement, and content regression checks.
* **Multi-Chapter Ready:** Replicable starter kit in `instances/template/` with full step-by-step instructions in [REPLICATION.md](./REPLICATION.md) and transparent unit economics in [COST-MODEL.md](./COST-MODEL.md).

## Scoped Grant Roadmap & Sustainability
1. **Milestone 1 — Multi-Chapter Self-Service & Public Portal:** Launch public web deployment (`cnmid.tech`), finalize `instances/template/` onboarding docs, and ship contributor governance (`LICENSE`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`).
2. **Milestone 2 — Midwest Regional & Campus Expansion:** Onboard partner chapters and student AI clubs across Madison, Chicago, Milwaukee, and Michigan with localized `sources.json` feeds and calendar/RSS exports.
3. **Milestone 3 — Open Talks & CFP Discovery Index:** Expand automated discovery of regional CFP deadlines, recorded talks, and schema-validated speaker directories.
4. **Post-Grant Sustainability:** Static Git-backed JSON storage + free-tier LLM extraction + hard-capped weekly scrape budgets keep recurring operating costs near **$0/month**.

## Project Structure
- `/client`: Vite + React frontend application with terminal-inspired UI components.
- `/server`: Python/Flask API endpoints for AI models and agentic workflows.
- `/docs`: Workshop guides, event documentation, and architecture notes.

## Getting Started
1. **Frontend**: Navigate to `client` and run `npm install`.
2. **Backend**: Navigate to `server` and run `pip install -r requirements.txt`.

## Community Schema Validation
From the repository root, use Node.js 22 and the committed dependency lockfile:

```bash
npm ci
npm run validate:schemas
npm run test:schemas
```

`validate:schemas` uses AJV with strict Draft-07 schema compilation and
`ajv-formats` to check the positive CNMid event fixture and the repository speaker
example. `test:schemas` covers valid/invalid fixtures, existing host values, format
checks, and CLI failure handling. No network services or credentials are needed
after dependency installation.

To validate your own JSON files (one object per file):

```bash
npm run validate:schemas -- event path/to/event.json
npm run validate:schemas -- speaker path/to/speaker.json path/to/another-speaker.json
```

The CLI exits nonzero for schema violations, unreadable files, malformed JSON, or
invalid arguments. Its canonical contracts are `schemas/events-schema.json` and
`schemas/speaker.schema.json`; event `primaryGroup` now accepts `CNMid` alongside
the existing groups. Checked-in fixtures are examples, not approved listings.

The **Validate Community Schemas** GitHub Actions workflow runs the same smoke
checks and `npm test` (schema/CLI, mocked discovery, and curated-content regression
suites) on every PR and push to `main`. The separate
`npm run validate:data` command and **Validate Corkboard Data** workflow continue
to validate published CNMid corkboard items against their own contract.

**Schema validity is not publication approval.** Geography, holiday-social
exclusions, source truth, host affiliation, freshness, and duplicate detection
remain outside these event/speaker schema checks. A valid record must still pass
the relevant editorial review; this change does not add those policies to either
schema.

## Discovery Safety and Local Configuration
Copy `.env.example` to `.env` at the repository root and supply the Firecrawl and
Gemini values privately. Existing environment variables take precedence; `.env`
is ignored by Git. Never commit or share real keys. `npm run discover` is the
**live, credit-consuming** entrypoint; it is not part of the test suite.

Before either provider is called, discovery sums `usage.runs` credits in the
rolling **(now minus seven days, now]** window and checks the configured
`weeklySpendingCeiling` (currently **35**). Cached calendar-week totals are not
trusted. A record exactly seven days old has expired; timezone offsets are
compared as instants.

The full enabled batch (at most five Firecrawl attempts) must fit. For example,
30 logged + 5 planned is allowed; 31 + 5 or any run at/above 35 is skipped in full
with a message and **exit code 0**, before credential checks, output creation, or
provider calls. Invalid/future-dated history or invalid credit values fail closed
with a nonzero exit. The existing emergency stop remains enforced.

For an allowed, configured run, the pending-output directory is created
recursively if missing; existing queued records are preserved. Each attempted
Firecrawl request counts as one logged credit, including failed/thrown requests.
Attempted spend is persisted even if a later request or extraction step throws.
The cached `creditsConsumedCurrentWeek` and `weekStartIso` are refreshed to reflect
the rolling window. These are local logged-credit limits, not provider billing
telemetry. Run workers serially against a shared ledger; the pre-flight check is
not a cross-process locking/reservation system.

```bash
npm test                    # Schema/CLI, discovery, and curated-content tests
npm run test:discovery      # Only the mocked budget/startup/accounting tests
npm run test:content        # Student directory, draft record, and source routing
npm run validate:schemas
npm run validate:data
```

Discovery tests use temporary data, dummy credentials and mocked providers; live
fetches are blocked. They spend **zero discovery credits** and do not modify the
committed ledger, sources, or corkboard records.

### Extraction model selection
The worker starts with stable [`gemini-3.5-flash-lite`](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)
and falls back to stable [`gemini-3.1-flash-lite`](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)
only on HTTP 503. It no longer probes the 3.8/3.6 Flash endpoints reported busy by
organizers. Google's [deprecation table](https://ai.google.dev/gemini-api/docs/deprecations)
reviewed December 2, 2026 still lists those endpoints without announced shutdown
dates; 503 responses are not proof of deprecation. These model IDs are documented,
not a claim that live capacity, credentials, or billing were tested.

## Student Perks Directory
See the [2026 Student Perks & Free Resources Directory](docs/student-perks-2026.md)
for 66 provider-linked entries across eight categories, including free tiers,
limited offers, paid discounts, and institution-provided licenses. Eligibility
and `.edu` requirements are provider-specific; closed/unconfirmed promotions are
explicitly labeled.

The companion `instances/cnmid/cnmid-2026-student-perks-directory.json` is a
`learning-library` **pending-review draft** at the requested instance-root
location, not an automatically published pin. The content suite explicitly checks
it against the unchanged Corkboard schema. The existing published-data validator
and UI still read only the published collection; no publication pipeline or
validation contract was changed.
