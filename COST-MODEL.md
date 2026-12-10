# Cost Model & API Budget Governance

A core design goal of `mosaic-community-toolkit` is **post-grant sustainability**: volunteer chapter organizers must be able to operate the discovery pipeline and public Corkboard with near-zero recurring infrastructure spend.

## Unit Economics
| Component | Provider / Mechanism | Cost Profile | Hard Guardrail |
| :--- | :--- | :--- | :--- |
| **Data Storage & Versioning** | Git + JSON files | **$0.00 / month** | Validated in GitHub Actions CI |
| **Static Frontend Hosting** | Next.js / Vite static build | **$0.00 / month** | GitHub Pages / Cloudflare / Vercel free tier |
| **Structured Extraction** | Gemini Flash-Lite (`3.5` / `3.1` fallback) | **$0.00 / month** (Free tier) | Automatic 503 fallback chain |
| **Web Scraping** | Firecrawl `v2/scrape` | Free tier / low-credit cap | **Fail-closed 35-credit rolling 7-day ceiling** |

## Fail-Closed Budget Guard (`worker/discover.ts`)
Before making any external network call or requiring API credentials, the discovery worker audits `credit-ledger.json`:
1. Sums every run within the rolling 7-day window (`604,800,000 ms`) rather than trusting cached totals.
2. Blocks execution if `creditsUsed + plannedTargets > weeklyCeiling` (35 credits/week, max 5 per run).
3. Fails closed on malformed timestamps, clock skew, or `emergencyStop: true`.
4. Logs attempted credits in a `finally` block so partial network errors can never bypass spend accounting.
