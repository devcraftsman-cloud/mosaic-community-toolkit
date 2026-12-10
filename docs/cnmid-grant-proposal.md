# Grant Application Narrative: Cloud Native Midwest (CNMid) & MOSAIC Community Toolkit

## 1. Problem Statement
Across Madison, Chicago, Milwaukee, and Michigan, thousands of cloud-native engineers, AI practitioners, and university students build in isolation because regional technical events, open-source workshops, recorded talks, and student developer perks are scattered across fragmented platforms.

## 2. Proposed Solution: Open-Source Civic Infrastructure
**Cloud Native Midwest (CNMid)**, powered by `mosaic-community-toolkit`, provides a zero-database, Git-backed **Community Corkboard** and budget-guarded automated discovery pipeline that any regional chapter or student organization can fork and deploy in under 15 minutes (`instances/template/`).

## 3. Verifiable Traction & Engineering Proof
* **37 Active Published Corkboard Records:** Verified regional workshops, MidwestCon 2026 and AWS Community Day Midwest talks, AI/cloud courses, and open-source builders' guides in `instances/cnmid/data/published/`.
* **66-Resource 2026 Student Perks Directory:** Curated across 8 technical categories for university builders and hackathon participants.
* **76 Automated Contract & Unit Tests:** Enforcing Draft-07 schema compliance, rolling 7-day API credit ceilings, and content integrity on every commit.
* **Active Regional Coalition:** Co-organized by Britany Taylor, Ryan Etten, and Cory Sherman alongside AAIF Madison, GDG Cloud Madison, THAT AI Guild, Third Coast Foundry, UW–Madison, UW–Whitewater, and Madison College.

## 4. Scoped Milestones
| Milestone | Key Deliverables | Verification Metric |
| :--- | :--- | :--- |
| **M1: Public Portal & Self-Service Kit** | Live web deployment at `mosaictoolkit.tech`, contributor governance docs, and `instances/template/` quickstart | Public URL live + 100% CI pass rate across 76+ tests |
| **M2: Midwest & Campus Expansion** | Onboard 4+ regional chapters/campus AI clubs (Madison, Chicago, Milwaukee, Michigan) + ICS/RSS feeds | >= 4 active `instances/*` directories with localized `sources.json` |
| **M3: Open Talks & CFP Discovery Index** | Automated regional CFP tracking, recorded talk indexing, and public speaker directory | >= 75 validated records including speaker and talk entries |

## 5. Post-Grant Sustainability ($0/Month Operating Baseline)
Static Git-backed JSON storage, free-tier edge hosting, free-tier Gemini Flash-Lite extraction, and a fail-closed 35-credit/week Firecrawl ceiling in `credit-ledger.json` keep recurring operating costs near **$0/month**.
