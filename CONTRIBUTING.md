# Contributing to MOSAIC Community Toolkit

Thank you for helping build open-source civic infrastructure for regional tech communities and student builders!

## Ways to Contribute
1. **Curate or Verify Corkboard Items:** Submit new events, learning resources, talks, or student perks under `instances/<instance>/data/published/` with complete `provenanceLog` metadata.
2. **Add Regional Discovery Sources:** Propose reliable, structured community calendars or talk indexes in `instances/<instance>/sources.json`.
3. **Improve Schemas & Tooling:** Extend Draft-07 contracts in `schemas/`, validation scripts in `packages/schema/`, or UI components in `client/`.

## Local Setup & Verification
```bash
npm ci
npm run validate:schemas
npm run validate:data
npm test
```

## Pull Request Checklist
* All JSON records pass `npm run validate:data` and `npm run validate:schemas`.
* All 76 automated tests pass via `npm test`.
* Never commit `.env` files or real API keys (`FIRECRAWL_API_KEY`, `GEMINI_API_KEY`).
* Discovery PRs preserve the fail-closed weekly credit guard in `worker/discover.ts`.
