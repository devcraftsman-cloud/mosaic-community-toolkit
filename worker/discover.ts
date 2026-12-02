import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { checkDiscoveryBudget } from "./discovery-budget.ts";

const MAX_CREDITS_THIS_RUN = 5;
// Stable lightweight extraction models; bypass the endpoints reported busy by organizers.
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;

interface DiscoveryOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  logger?: Pick<Console, "log" | "warn">;
}

// Importing the worker never starts discovery. Tests inject providers and use temp data.
export async function runDiscovery(options: DiscoveryOptions = {}) {
  const cwd = options.cwd ?? process.cwd();
  const env = { ...(options.env ?? process.env) };
  const fetchProvider = options.fetchImpl ?? globalThis.fetch;
  const now = options.now ?? (() => new Date());
  const logger = options.logger ?? console;

  // Load .env manually without extra dependencies; process environment takes precedence.
  const envPath = path.join(cwd, ".env");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
      const [k, ...v] = line.split("=");
      if (k && v.length && !env[k.trim()]) env[k.trim()] = v.join("=").trim();
    }
  }

  const ledgerPath = path.resolve(cwd, "instances/cnmid/credit-ledger.json");
  const sourcesPath = path.resolve(cwd, "instances/cnmid/sources.json");
  const pendingDir = path.resolve(cwd, "instances/cnmid/data/pending");
  const publishedDir = path.resolve(cwd, "instances/cnmid/data/published");
  const ledger = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  if (ledger.guardrails?.emergencyStop) {
    throw new Error("Emergency stop is active in credit-ledger.json");
  }

  const sources = JSON.parse(fs.readFileSync(sourcesPath, "utf8"));
  const targets = sources.targets
    .filter((t) => t.enabled)
    .sort((a, b) => (a.lastScrapedAt || "").localeCompare(b.lastScrapedAt || ""))
    .slice(0, MAX_CREDITS_THIS_RUN);
  const budget = checkDiscoveryBudget(ledger, targets.length, now());
  if (!budget.allowed) {
    logger.log(`Discovery skipped: ${budget.creditsUsed}/${budget.ceiling} credits used in the rolling 7-day window; planned batch needs ${budget.plannedCredits}.`);
    return { skipped: true, creditsSpent: 0 };
  }
  if (!Number.isSafeInteger(ledger.usage.creditsConsumedTotal) || ledger.usage.creditsConsumedTotal < 0) {
    throw new Error("Invalid cumulative discovery credits");
  }

  const FIRECRAWL_KEY = env.FIRECRAWL_API_KEY;
  const GEMINI_KEY = env.GEMINI_API_KEY;
  if (!FIRECRAWL_KEY || FIRECRAWL_KEY.startsWith("your_")) {
    throw new Error("Missing FIRECRAWL_API_KEY; see .env.example");
  }
  if (!GEMINI_KEY || GEMINI_KEY.startsWith("your_")) {
    throw new Error("Missing GEMINI_API_KEY; see .env.example");
  }

  // Recursive creation is idempotent and preserves any existing queued records.
  fs.mkdirSync(pendingDir, { recursive: true });
  const existingUrls = new Set(
    [...fs.readdirSync(publishedDir), ...fs.readdirSync(pendingDir)]
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        const dir = fs.existsSync(path.join(publishedDir, f)) ? publishedDir : pendingDir;
        return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).canonicalUrl;
      })
  );

  let creditsSpent = 0;
  try {
    for (const target of targets) {
      logger.log(`🔍 Scraping [${target.sourceId}]: ${target.url}`);
      // Count attempts before calling Firecrawl, including requests that later throw.
      creditsSpent++;
      target.lastScrapedAt = now().toISOString();
      const fcRes = await fetchProvider("https://api.firecrawl.dev/v1/scrape", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${FIRECRAWL_KEY}`
        },
        body: JSON.stringify({
          url: target.url,
          formats: ["markdown"],
          onlyMainContent: true
        })
      });
      if (!fcRes.ok) {
        logger.warn(`⚠️ Firecrawl error on ${target.sourceId}: ${fcRes.status}`);
        continue;
      }

      const fcData = await fcRes.json();
      const markdown = (fcData.data?.markdown || "").slice(0, 14000);
      if (!markdown) continue;

      const prompt = `Extract up to 3 distinct, real, upcoming or evergreen tech resources/events from this page for the Cloud Native Midwest (CNMid) community board.
Category must be "${target.category}". Base tags: ${JSON.stringify(target.tags)}.
Never include private street addresses if an event is RSVP-only.
Return ONLY a JSON array of objects with keys: title (max 120 chars), summary (15-260 chars), canonicalUrl (valid full http/https URL), publisherName, city (optional), state (optional), startsAt (optional ISO-8601 string), tags (lowercase kebab-case array).
Markdown content:
${markdown}`;

      let gemRes;
      for (const model of GEMINI_MODELS) {
        gemRes = await fetchProvider(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: "application/json" }
            })
          }
        );
        if (gemRes.status !== 503) break;
        logger.log(`⏳ ${model} busy (503), falling back...`);
      }

      if (!gemRes.ok) {
        logger.warn(`⚠️ Gemini error on ${target.sourceId}: ${gemRes.status}`, await gemRes.text());
        continue;
      }

      const gemData = await gemRes.json();
      const rawText = gemData.candidates?.[0]?.content?.parts?.[0]?.text || "[]";
      let extracted = [];
      try {
        extracted = JSON.parse(rawText);
      } catch {
        continue;
      }

      const timestamp = now().toISOString();
      for (const item of extracted) {
        if (!item.canonicalUrl || existingUrls.has(item.canonicalUrl)) continue;
        existingUrls.add(item.canonicalUrl);
        const slug = item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
        const id = `cnmid-${slug}-${crypto.randomBytes(3).toString("hex")}`;
        const corkboardItem = {
          id,
          instanceId: "cnmid",
          communityIds: ["cnmid"],
          category: target.category,
          title: item.title.slice(0, 140),
          summary: item.summary.slice(0, 280),
          canonicalUrl: item.canonicalUrl,
          alternateUrls: [],
          ...(item.city ? { location: { mode: "in-person", city: item.city, state: item.state || "WI" } } : {}),
          sourceId: target.sourceId,
          sourceType: "firecrawl-discovered",
          attribution: { publisherName: item.publisherName || target.sourceId },
          participation: { mode: target.category === "learning-library" ? "async-contribution" : "rsvp-requested" },
          dates: {
            ...(item.startsAt ? { startsAt: item.startsAt } : {}),
            discoveredAt: timestamp,
            lastVerifiedAt: timestamp
          },
          status: "pending-review",
          isSponsored: false,
          tags: Array.from(new Set([...target.tags, ...(item.tags || [])])).map((t) =>
            t.toLowerCase().replace(/[^a-z0-9-]+/g, "-")
          ),
          provenanceLog: [
            { timestamp, actor: "firecrawl-gemini-worker", action: "discovered-pending-review", note: `Scraped from ${target.url}` }
          ]
        };
        fs.writeFileSync(path.join(pendingDir, `${id}.json`), JSON.stringify(corkboardItem, null, 2) + "\n");
        logger.log(`📌 Queued for review: ${corkboardItem.title}`);
      }
    }
  } finally {
    // Persist attempted credits even if a provider or extraction step throws.
    if (creditsSpent > 0) {
      ledger.usage.creditsConsumedTotal += creditsSpent;
      ledger.usage.creditsConsumedCurrentWeek = budget.creditsUsed + creditsSpent;
      ledger.usage.weekStartIso = budget.windowStart;
      ledger.usage.runs.push({ timestamp: now().toISOString(), creditsSpent, targetsChecked: creditsSpent });
      fs.writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2) + "\n");
      fs.writeFileSync(sourcesPath, JSON.stringify(sources, null, 2) + "\n");
    }
  }
  logger.log(`✅ Discovery complete. Credits used: ${creditsSpent}/${MAX_CREDITS_THIS_RUN}`);
  return { skipped: false, creditsSpent };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    await runDiscovery();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
