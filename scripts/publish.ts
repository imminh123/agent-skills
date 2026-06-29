#!/usr/bin/env node
/**
 * Pre-publish checklist: validates all skills, checks git status, and summarizes what will be published.
 */
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SKILLS_DIR = join(import.meta.dirname, "..", "skills");

function run(cmd: string): string {
  return execSync(cmd, { encoding: "utf-8" }).trim();
}

console.log("=== Pre-publish checklist ===\n");

// 1. Git status
const gitStatus = run("git status --porcelain");
if (gitStatus) {
  console.error("✗ Uncommitted changes detected. Commit or stash before publishing.");
  console.error(gitStatus);
  process.exit(1);
}
console.log("✓ Working tree clean");

// 2. Run validate
try {
  run("node --import tsx/esm scripts/validate.ts");
  console.log("✓ All skills valid");
} catch (e) {
  console.error("✗ Validation failed");
  process.exit(1);
}

// 3. List skills to publish
console.log("\nSkills to publish:");
for (const skillDir of readdirSync(SKILLS_DIR)) {
  const skillPath = join(SKILLS_DIR, skillDir);
  if (!statSync(skillPath).isDirectory()) continue;
  const skillMd = join(skillPath, "SKILL.md");
  try {
    const content = readFileSync(skillMd, "utf-8");
    const descMatch = content.match(/^description:\s*(.+)$/m);
    const desc = descMatch?.[1]?.trim() ?? "(no description)";
    console.log(`  • ${skillDir}: ${desc.slice(0, 80)}${desc.length > 80 ? "..." : ""}`);
  } catch {
    // skip
  }
}

// 4. Current tag
const tags = run("git tag --sort=-version:refname").split("\n").filter(Boolean);
const latest = tags[0] ?? "none";
console.log(`\nLatest tag: ${latest}`);
console.log('\nTo publish, create a new git tag and push:');
console.log('  git tag v1.x.x && git push origin v1.x.x');
