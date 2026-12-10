# Multi-Chapter Replication Guide

`mosaic-community-toolkit` is designed as a multi-tenant, Git-backed civic platform. Any CNCF chapter, university AI club, or regional tech guild can deploy an independent Community Corkboard in under 15 minutes with zero backend database hosting.

## Quickstart (3 Commands)
```bash
# 1. Copy the starter template to your chapter slug
cp -r instances/template instances/my-chapter

# 2. Customize instances/my-chapter/communities.json and sources.json
# 3. Validate contracts and test suites
npm run validate:schemas && npm test
```

## Architecture Principles for Chapters
* **Zero Database Overhead:** Approved records live as human-auditable JSON files in `instances/<slug>/data/published/` with full `provenanceLog` history.
* **Strict Schema Contracts:** Every entry is verified against Draft-07 JSON Schemas (`schemas/`) via AJV before merge.
* **Human-in-the-Loop Curation:** Automated discovery writes only to `data/pending/` (`"status": "pending-review"`); maintainers review and promote records to `data/published/` (`"status": "active"`).
* **Hard Budget Guardrails:** Each instance enforces its own rolling 7-day API credit ceiling in `credit-ledger.json`.
