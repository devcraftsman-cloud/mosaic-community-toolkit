# Cloud Native Midwest (CNMid) — Community Corkboard Instance

> Regional open-source intelligence hub connecting cloud-native builders, AI engineers, and university students across Madison, Chicago, Milwaukee, and Michigan.

## Mission & Regional Scope
**Cloud Native Midwest (CNMid)** eliminates fragmented event discovery and resource silos across the Upper Midwest by aggregating verified technical meetups, recorded conference talks, open-source workshops, and student developer perks into a single, schema-validated Community Corkboard (`mosaictoolkit.tech`).

### Geographic Footprint & Partner Ecosystem
* **Core Hubs:** Madison, WI; Chicago, IL; Milwaukee, WI; and Michigan regional chapters.
* **Community Collaborators:** Agentic AI Foundation (AAIF) Community Madison, GDG Cloud Madison, THAT AI Guild, Madison Artificial Intelligence, and MOSAIC.
* **Academic & Hackathon Pipelines:** University of Wisconsin–Madison, UW–Whitewater, Madison College, and the Third Coast Foundry Midwest-to-San Francisco Student AI Hackathon.

## Governance & Editorial Policy
* **Co-Organizers:** Britany Taylor (Marketing, Operations & Sync Coordinator), Ryan Etten, and Cory Sherman.
* **Human-in-the-Loop Curation:** Automated discovery via `worker/discover.ts` writes exclusively to `instances/cnmid/data/pending/` (`"status": "pending-review"`). Maintainers verify each entry and append a `provenanceLog` audit record when promoting to `instances/cnmid/data/published/` (`"status": "active"`).

## Corkboard Verticals
1. **Regional Meetups & Builders' Jams**
2. **Talks & Presentations Library** (MidwestCon 2026, AWS Community Day Midwest, CNCF Online Programs)
3. **Free Cloud & AI Learning Paths** (AWS Skill Builder, IBM watsonx Orchestrate, Linux Foundation / CNCF)
4. **Builders' Corner & Technical Deep Dives** (AMD ROCm / Ryzen AI, NVIDIA, OpenTelemetry, OpenFeature)
5. **2026 Student Perks & Hackathon Directory** (66 verified resources across 8 categories)
6. **Speaker & CFP Directory** (`schemas/speaker.schema.json`)
7. **Open-Source Community Tooling** (Git-backed JSON contracts, AJV CLI validation, reusable chapter templates)
8. **Focus & Builder Wellness Resources**
