import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import Ajv from "ajv";
import addFormats from "ajv-formats";

const readJson = (relativePath: string) => JSON.parse(
  fs.readFileSync(new URL(relativePath, import.meta.url), "utf8")
);
const directory = fs.readFileSync(new URL("../docs/student-perks-2026.md", import.meta.url), "utf8");
const item = readJson("../instances/cnmid/cnmid-2026-student-perks-directory.json");
const schema = readJson("../packages/schema/corkboard-item.schema.json");
const sources = readJson("../instances/cnmid/sources.json");
const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const validate = ajv.compile(schema);

// Keep the requested catalog complete, without treating its offers as live entitlements.
const categories: Record<string, string[]> = {
  "1. AI & Coding": [
    "GitHub Student Developer Pack", "GitHub Copilot", "Cursor for Students", "Google Gemini Student Plan",
    "Perplexity Pro", "HuggingFace", "Google Colab", "JetBrains Student Pack", "Replit for Education",
    "GitKraken Student Bundle", "Oracle Cloud Free Tier", "Red Hat Developer Program",
  ],
  "2. Cloud & Hosting": [
    "Azure for Students", "AWS Educate", "Google Cloud Student Resources", "DigitalOcean", "MongoDB Atlas",
    "Heroku Student Benefits", "Cloudflare Student Program", "Vercel", "Render",
  ],
  "3. Design & Creative": [
    "Figma for Education", "v0.app", "Canva for Education/Pro", "Framer for Students", "Autodesk Education",
    "Adobe Creative Cloud Student Plan", "Unity Student Plan", "Blender", "Miro Education",
  ],
  "4. Productivity": [
    "Notion Education Plus", "Microsoft 365 Education", "ClickUp for Education", "Airtable Education",
    "Loom for Education", "Linear for Students", "Obsidian Student Discounts", "Readwise Student Pricing",
    "Raycast Student Discount",
  ],
  "5. Learning & Certifications": [
    "DataCamp", "Coursera Financial Aid", "edX Course Auditing", "Educative Student Plan", "IBM SkillsBuild",
    "Microsoft Learn Student Hub", "Meta Blueprint", "NVIDIA Academic Program",
  ],
  "6. Cybersecurity & Interview Prep": [
    "Hack The Box Academy", "TryHackMe Student Discount", "LeetCode Student Plan", "InterviewBit", "HackerRank", "Kaggle",
  ],
  "7. Engineering & CAD": [
    "Ansys Student", "SolidWorks for Students", "Onshape Education", "MATLAB Campus Licensing", "NI Academic Discounts",
  ],
  "8. Entertainment & General Student Discounts": [
    "Amazon Prime Student", "Spotify Premium Student", "Apple Music Student", "YouTube Premium Student",
    "UNIDAYS", "Student Beans", "Apple Education Store", "Samsung Student Discounts",
  ],
};

for (const [heading, expected] of Object.entries(categories)) {
  test(`student directory includes every requested entry in ${heading}`, () => {
    const start = directory.indexOf(`## ${heading}\n`);
    assert.notEqual(start, -1);
    const end = directory.indexOf("\n## ", start + 4);
    const section = directory.slice(start, end === -1 ? undefined : end);
    const entries = [...section.matchAll(/^\| \[([^\]]+)\]\((https:\/\/[^\s)]+)\) \|/gm)];
    assert.deepEqual(entries.map((match) => match[1]), expected);
    for (const match of entries) assert.equal(new URL(match[2]).protocol, "https:");
  });
}

test("student directory has exactly eight categories and 66 distinct resources", () => {
  assert.equal((directory.match(/^## [1-8]\. /gm) || []).length, 8);
  const names = [...directory.matchAll(/^\| \[([^\]]+)\]/gm)].map((match) => match[1]);
  assert.equal(names.length, 66);
  assert.equal(new Set(names).size, 66);
});

test("student directory retains attribution and accurately qualifies verification", () => {
  assert.match(directory, /https:\/\/github\.com\/jhaxce\/student-perks/);
  assert.match(directory, /Copyright \(c\) 2025 Jeric Aminola/);
  assert.match(directory, /valid `\.edu` email ready for verification where required/);
  assert.match(directory, /Not everything below is free or student-exclusive/);
  assert.match(directory, /Recheck/);
  assert.match(directory, /Closed promotion/);
  assert.match(directory, /September 30, 2026/);
});

test("student directory draft validates against the unchanged Corkboard contract", () => {
  assert.equal(validate(item), true, JSON.stringify(validate.errors));
  assert.equal(item.category, "learning-library");
  assert.equal(item.isSponsored, false);
});

test("student directory draft has the requested canonical URL and schema-safe tags", () => {
  assert.equal(item.canonicalUrl,
    "https://github.com/devcraftsman-cloud/mosaic-community-toolkit/blob/main/docs/student-perks-2026.md");
  assert.deepEqual(item.tags, ["student-perks", "free-tools", "cloud-credits", "ai-tools", "hackathon"]);
  assert.ok(item.tags.every((tag: string) => !tag.startsWith("#")));
});

test("student directory remains an explicit review draft without fabricated human approval", () => {
  assert.equal(item.status, "pending-review");
  assert.equal(item.humanVerifiedBy, undefined);
  assert.equal(item.humanVerifiedAt, undefined);
  assert.match(directory, /not.*automatically loaded by the UI/);
});

test("UW Madison events route to a schema-supported community category", () => {
  const target = sources.targets.find((entry: { sourceId: string }) => entry.sourceId === "uw-madison-cs-events");
  assert.equal(target.category, "community-board");
  assert.ok(schema.properties.category.enum.includes(target.category));
  assert.equal(target.url, "https://www.cs.wisc.edu/events/");
  assert.deepEqual(target.tags, ["universities-and-schools", "madison-tech-meets"]);
});
