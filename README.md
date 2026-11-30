# MOSAIC Community Toolkit

> Open-source infrastructure, interactive AI fine-tuning workshops, and developer tooling for the MOSAIC community.

## Project Structure
- `/client`: Next.js frontend application with terminal-inspired UI components.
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
checks and `npm test` (schema/CLI and mocked discovery regression suites) on every
PR and push to `main`. The separate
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
npm test                    # All schema/CLI and discovery regression tests
npm run test:discovery      # Only the mocked budget/startup/accounting tests
npm run validate:schemas
npm run validate:data
```

Discovery tests use temporary data, dummy credentials and mocked providers; live
fetches are blocked. They spend **zero discovery credits** and do not modify the
committed ledger, sources, or corkboard records.
