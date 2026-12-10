import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { after, mock, test, type TestContext } from "node:test";
import { checkDiscoveryBudget, ROLLING_WEEK_MS } from "../worker/discovery-budget.ts";
import { runDiscovery } from "../worker/discover.ts";

const NOW = new Date("2026-11-30T12:00:00Z");
const env = { FIRECRAWL_API_KEY: "test-only-firecrawl", GEMINI_API_KEY: "test-only-gemini" };
const logger = { log() {}, warn() {} };
const root = fileURLToPath(new URL("../", import.meta.url));
type Run = { timestamp: string; creditsSpent: number };
const recent = (creditsSpent: number): Run => ({ timestamp: NOW.toISOString(), creditsSpent });

// Even a regression that bypasses the injected mock cannot reach a real provider.
const networkBlocker = mock.method(globalThis, "fetch", async () => {
  throw new Error("Live provider calls are forbidden in discovery tests");
});
after(() => {
  try {
    assert.equal(networkBlocker.mock.callCount(), 0, "worker must use only injected providers");
  } finally {
    mock.restoreAll();
  }
});

function ledgerWith(runs: Run[] = []) {
  return {
    guardrails: { emergencyStop: false, weeklySpendingCeiling: 35 },
    usage: {
      creditsConsumedTotal: runs.reduce((sum, run) => sum + run.creditsSpent, 0),
      creditsConsumedCurrentWeek: 999, // Deliberately stale: never the budget source of truth.
      weekStartIso: "2026-01-01T00:00:00Z",
      runs,
    },
  };
}

for (const [used, planned, allowed] of [
  [0, 5, true], [30, 5, true], [31, 5, false], [34, 1, true],
  [35, 1, false], [36, 1, false], [35, 0, false],
] as const) {
  test(`budget: ${used} logged + ${planned} planned => ${allowed ? "allow" : "block"}`, () => {
    const budget = checkDiscoveryBudget(ledgerWith([recent(used)]), planned, NOW);
    assert.equal(budget.allowed, allowed);
    assert.equal(budget.creditsUsed, used);
  });
}

test("budget boundary matrix never allows a run over the ceiling", () => {
  for (let used = 0; used <= 40; used++) {
    for (let planned = 0; planned <= 5; planned++) {
      assert.equal(checkDiscoveryBudget(ledgerWith([recent(used)]), planned, NOW).allowed,
        used < 35 && used + planned <= 35);
    }
  }
});

test("budget sums every recent run instead of trusting cached weekly totals", () => {
  const budget = checkDiscoveryBudget(ledgerWith([recent(12), recent(13), recent(5)]), 5, NOW);
  assert.equal(budget.creditsUsed, 30);
  assert.equal(budget.allowed, true);
});

for (const [age, allowed] of [
  [ROLLING_WEEK_MS + 1, true], [ROLLING_WEEK_MS, true], [ROLLING_WEEK_MS - 1, false], [0, false],
] as const) {
  test(`rolling window: run age ${age}ms => ${allowed ? "expired" : "counted"}`, () => {
    const run = { timestamp: new Date(NOW.getTime() - age).toISOString(), creditsSpent: 35 };
    assert.equal(checkDiscoveryBudget(ledgerWith([run]), 1, NOW).allowed, allowed);
  });
}

test("budget compares timestamps by instant, including explicit timezone offsets", () => {
  const run = { timestamp: "2026-11-30T06:00:00-06:00", creditsSpent: 35 };
  assert.equal(checkDiscoveryBudget(ledgerWith([run]), 1, NOW).allowed, false);
});

test("budget fails closed on malformed or future run timestamps", () => {
  for (const timestamp of ["not-a-date", "1", "2026-11-29", "2026-02-30T00:00:00Z", "2026-12-01T00:00:00Z"]) {
    assert.throws(() => checkDiscoveryBudget(ledgerWith([{ timestamp, creditsSpent: 1 }]), 1, NOW), /timestamp/);
  }
});

test("budget fails closed on missing history and invalid credit numbers", () => {
  for (const credits of [-1, 1.5, NaN, Infinity, "5", undefined]) {
    const ledger = ledgerWith([recent(credits as number)]);
    assert.throws(() => checkDiscoveryBudget(ledger, 1, NOW), /logged discovery credits/);
  }
  const ledger = ledgerWith();
  Reflect.set(ledger.usage, "runs", null);
  assert.throws(() => checkDiscoveryBudget(ledger, 1, NOW), /run history/);
});

test("budget validates ceiling, planned spend and clock before allowing calls", () => {
  for (const ceiling of [-1, 1.5, NaN, Infinity, "35", undefined]) {
    const ledger = ledgerWith();
    Reflect.set(ledger.guardrails, "weeklySpendingCeiling", ceiling);
    assert.throws(() => checkDiscoveryBudget(ledger, 1, NOW), /ceiling/);
  }
  for (const planned of [-1, 1.5, Infinity]) {
    assert.throws(() => checkDiscoveryBudget(ledgerWith(), planned, NOW), /planned/);
  }
  assert.throws(() => checkDiscoveryBudget(ledgerWith(), 1, new Date(NaN)), /clock/);
});

function workspace(t: TestContext, runs: Run[] = [], targetCount = 1) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "mosaic-discovery-test-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const instance = path.join(cwd, "instances/cnmid");
  const pending = path.join(instance, "data/pending");
  const published = path.join(instance, "data/published");
  fs.mkdirSync(published, { recursive: true });
  const ledgerPath = path.join(instance, "credit-ledger.json");
  const sourcesPath = path.join(instance, "sources.json");
  fs.writeFileSync(ledgerPath, JSON.stringify(ledgerWith(runs)));
  fs.writeFileSync(sourcesPath, JSON.stringify({ targets: Array.from({ length: targetCount }, (_, index) => ({
    sourceId: `source-${index}`, url: `https://example.org/source-${index}`,
    category: "learning-library", tags: ["test"], enabled: true,
  })) }));
  const readLedger = () => JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  return { cwd, pending, published, ledgerPath, sourcesPath, readLedger };
}

function providers(items: object[] = []) {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url === "https://api.firecrawl.dev/v2/scrape") {
      return Response.json({ data: { markdown: "Example resource page" } });
    }
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(items) }] } }] });
    }
    throw new Error("Unexpected mocked provider URL");
  };
  return { fetchImpl, calls };
}

function options(cwd: string, fetchImpl: typeof fetch) {
  return { cwd, env, fetchImpl, now: () => NOW, logger };
}

for (const used of [31, 35, 36]) {
  test(`worker skips ${used} + 5 before providers, credentials or filesystem writes`, async (t) => {
    const ws = workspace(t, [recent(used)], 5);
    const before = fs.readFileSync(ws.ledgerPath, "utf8");
    const fake = providers();
    const result = await runDiscovery({ ...options(ws.cwd, fake.fetchImpl), env: {} });
    assert.deepEqual(result, { skipped: true, creditsSpent: 0 });
    assert.equal(fake.calls.length, 0);
    assert.equal(fs.readFileSync(ws.ledgerPath, "utf8"), before);
    assert.equal(fs.existsSync(ws.pending), false);
  });
}

test("worker allows an exact-fit five-source batch and preserves per-run cap", async (t) => {
  const ws = workspace(t, [recent(30)], 12);
  const fake = providers();
  assert.deepEqual(await runDiscovery(options(ws.cwd, fake.fetchImpl)), { skipped: false, creditsSpent: 5 });
  assert.equal(fake.calls.filter((url) => url.includes("firecrawl.dev")).length, 5);
  assert.equal(fake.calls.length, 10);
  assert.equal(ws.readLedger().usage.creditsConsumedCurrentWeek, 35);
  assert.equal(ws.readLedger().usage.creditsConsumedTotal, 35);
  assert.equal(ws.readLedger().usage.runs.at(-1).creditsSpent, 5);
});

test("worker reserves actual enabled target count, not the fixed maximum", async (t) => {
  const ws = workspace(t, [recent(34)], 2);
  const sources = JSON.parse(fs.readFileSync(ws.sourcesPath, "utf8"));
  sources.targets[1].enabled = false;
  fs.writeFileSync(ws.sourcesPath, JSON.stringify(sources));
  const fake = providers();
  assert.equal((await runDiscovery(options(ws.cwd, fake.fetchImpl))).creditsSpent, 1);
  assert.equal(ws.readLedger().usage.creditsConsumedCurrentWeek, 35);
});

test("worker creates a missing pending directory and queues mocked output", async (t) => {
  const ws = workspace(t);
  const fake = providers([{
    title: "Example course", summary: "A synthetic course used only by tests.",
    canonicalUrl: "https://example.org/course", publisherName: "Example", tags: [],
  }]);
  assert.equal(fs.existsSync(ws.pending), false);
  await runDiscovery(options(ws.cwd, fake.fetchImpl));
  const files = fs.readdirSync(ws.pending);
  assert.equal(files.length, 1);
  const item = JSON.parse(fs.readFileSync(path.join(ws.pending, files[0]), "utf8"));
  assert.equal(item.status, "pending-review");
  assert.equal(item.canonicalUrl, "https://example.org/course");
});

test("pending-directory startup is idempotent and preserves deduplicated records", async (t) => {
  const ws = workspace(t);
  fs.mkdirSync(ws.pending);
  const file = path.join(ws.pending, "existing.json");
  const content = JSON.stringify({ canonicalUrl: "https://example.org/course" });
  fs.writeFileSync(file, content);
  const fake = providers([{ canonicalUrl: "https://example.org/course" }]);
  await runDiscovery(options(ws.cwd, fake.fetchImpl));
  assert.deepEqual(fs.readdirSync(ws.pending), ["existing.json"]);
  assert.equal(fs.readFileSync(file, "utf8"), content);
});

test("pending path occupied by a file fails before any provider call", async (t) => {
  const ws = workspace(t);
  fs.writeFileSync(ws.pending, "preserve me");
  const fake = providers();
  await assert.rejects(runDiscovery(options(ws.cwd, fake.fetchImpl)), /EEXIST/);
  assert.equal(fake.calls.length, 0);
  assert.equal(fs.readFileSync(ws.pending, "utf8"), "preserve me");
});

test("old credits expire and cached window totals are refreshed after a run", async (t) => {
  const ws = workspace(t, [{ timestamp: new Date(NOW.getTime() - ROLLING_WEEK_MS).toISOString(), creditsSpent: 35 }]);
  const fake = providers();
  await runDiscovery(options(ws.cwd, fake.fetchImpl));
  assert.equal(ws.readLedger().usage.creditsConsumedCurrentWeek, 1);
  assert.equal(ws.readLedger().usage.creditsConsumedTotal, 36);
  assert.equal(ws.readLedger().usage.weekStartIso, new Date(NOW.getTime() - ROLLING_WEEK_MS).toISOString());
});

test("no enabled targets creates pending safely without provider calls or logging spend", async (t) => {
  const ws = workspace(t, [], 0);
  const before = fs.readFileSync(ws.ledgerPath, "utf8");
  const fake = providers();
  assert.equal((await runDiscovery(options(ws.cwd, fake.fetchImpl))).creditsSpent, 0);
  assert.equal(fs.statSync(ws.pending).isDirectory(), true);
  assert.equal(fake.calls.length, 0);
  assert.equal(fs.readFileSync(ws.ledgerPath, "utf8"), before);
});

test("worker fails closed on invalid history before creating output or calling providers", async (t) => {
  const ws = workspace(t, [{ timestamp: "not-a-date", creditsSpent: 1 }]);
  const fake = providers();
  await assert.rejects(runDiscovery(options(ws.cwd, fake.fetchImpl)), /timestamp/);
  assert.equal(fake.calls.length, 0);
  assert.equal(fs.existsSync(ws.pending), false);
});

test("emergency stop remains a hard no-provider guard", async (t) => {
  const ws = workspace(t);
  const ledger = ws.readLedger();
  ledger.guardrails.emergencyStop = true;
  fs.writeFileSync(ws.ledgerPath, JSON.stringify(ledger));
  const fake = providers();
  await assert.rejects(runDiscovery(options(ws.cwd, fake.fetchImpl)), /Emergency stop/);
  assert.equal(fake.calls.length, 0);
});

test("both provider credentials are still required for an allowed run", async (t) => {
  const ws = workspace(t);
  const fake = providers();
  for (const credentials of [{}, { FIRECRAWL_API_KEY: "test-only" }]) {
    await assert.rejects(runDiscovery({ ...options(ws.cwd, fake.fetchImpl), env: credentials }), /Missing .*_API_KEY/);
  }
  assert.equal(fake.calls.length, 0);
});

test("a thrown Firecrawl request still logs the attempted credit", async (t) => {
  const ws = workspace(t, [recent(34)]);
  const fetchImpl: typeof fetch = async () => { throw new Error("Synthetic request failure"); };
  await assert.rejects(runDiscovery(options(ws.cwd, fetchImpl)), /Synthetic request failure/);
  const usage = ws.readLedger().usage;
  assert.equal(usage.creditsConsumedCurrentWeek, 35);
  assert.equal(usage.runs.at(-1).creditsSpent, 1);
  // The next run is blocked even though the previous provider call threw.
  const fake = providers();
  assert.equal((await runDiscovery(options(ws.cwd, fake.fetchImpl))).skipped, true);
  assert.equal(fake.calls.length, 0);
});

test("a failed Firecrawl response counts one credit and skips Gemini", async (t) => {
  const ws = workspace(t);
  let calls = 0;
  const fetchImpl: typeof fetch = async () => { calls++; return new Response("error", { status: 500 }); };
  await runDiscovery(options(ws.cwd, fetchImpl));
  assert.equal(calls, 1);
  assert.equal(ws.readLedger().usage.runs.at(-1).creditsSpent, 1);
});

test("a Gemini failure still persists the preceding Firecrawl credit", async (t) => {
  const ws = workspace(t);
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls++;
    if (calls === 1) return Response.json({ data: { markdown: "Example page" } });
    throw new Error("Synthetic extraction failure");
  };
  await assert.rejects(runDiscovery(options(ws.cwd, fetchImpl)), /Synthetic extraction failure/);
  assert.equal(calls, 2);
  assert.equal(ws.readLedger().usage.runs.at(-1).creditsSpent, 1);
});

test("Gemini 503 fallback does not consume extra Firecrawl credits", async (t) => {
  const ws = workspace(t);
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("firecrawl.dev")) return Response.json({ data: { markdown: "Example page" } });
    if (url.includes("gemini-3.5-flash-lite")) return new Response("Busy", { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: "[]" }] } }] });
  };
  await runDiscovery(options(ws.cwd, fetchImpl));
  assert.equal(calls.length, 3);
  assert.ok(calls[1].includes("gemini-3.5-flash-lite"));
  assert.ok(calls[2].includes("gemini-3.1-flash-lite"));
  assert.ok(calls.every((url) => !url.includes("gemini-3.8-flash") && !url.includes("gemini-3.6-flash")));
  assert.equal(ws.readLedger().usage.runs.at(-1).creditsSpent, 1);
});

test("Gemini extraction starts directly with the supported Flash-Lite primary", async (t) => {
  const ws = workspace(t);
  const fake = providers();
  await runDiscovery(options(ws.cwd, fake.fetchImpl));
  assert.equal(fake.calls.length, 2);
  assert.ok(fake.calls[1].includes("/models/gemini-3.5-flash-lite:generateContent"));
  assert.ok(fake.calls.every((url) => !url.includes("gemini-3.8-flash") && !url.includes("gemini-3.6-flash")));
  assert.equal(ws.readLedger().usage.runs.at(-1).creditsSpent, 1);
});

test("invalid cumulative ledger totals fail closed before calls", async (t) => {
  const ws = workspace(t);
  const ledger = ws.readLedger();
  ledger.usage.creditsConsumedTotal = -1;
  fs.writeFileSync(ws.ledgerPath, JSON.stringify(ledger));
  const fake = providers();
  await assert.rejects(runDiscovery(options(ws.cwd, fake.fetchImpl)), /cumulative discovery credits/);
  assert.equal(fake.calls.length, 0);
});

test("CLI exits cleanly for reached and projected-overflow budgets without keys", (t) => {
  for (const used of [31, 35]) {
    // Use real current time for the CLI; no providers are reachable without keys.
    const ws = workspace(t, [{ timestamp: new Date(Date.now() - 1000).toISOString(), creditsSpent: used }], 5);
    const result = spawnSync(process.execPath,
      ["--import", import.meta.resolve("tsx"), path.join(root, "worker/discover.ts")],
      { cwd: ws.cwd, env: { ...process.env, FIRECRAWL_API_KEY: "", GEMINI_API_KEY: "" }, encoding: "utf8", timeout: 10000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Discovery skipped:/);
    assert.equal(result.stderr, "");
  }
});
