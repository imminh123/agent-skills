#!/usr/bin/env node
/**
 * Validates all SKILL.md files in skills/ to ensure they have required frontmatter.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SKILLS_DIR = join(import.meta.dirname, "..", "skills");

interface FrontmatterResult {
  name?: string;
  description?: string;
}

function parseFrontmatter(content: string): FrontmatterResult {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const result: FrontmatterResult = {};
  for (const line of match[1].split("\n")) {
    const [key, ...rest] = line.split(":");
    if (key && rest.length) {
      const value = rest.join(":").trim();
      if (key.trim() === "name") result.name = value;
      if (key.trim() === "description") result.description = value;
    }
  }
  return result;
}

let errors = 0;

for (const skillDir of readdirSync(SKILLS_DIR)) {
  const skillPath = join(SKILLS_DIR, skillDir);
  if (!statSync(skillPath).isDirectory()) continue;

  const skillMd = join(skillPath, "SKILL.md");
  let content: string;
  try {
    content = readFileSync(skillMd, "utf-8");
  } catch {
    console.error(`✗ ${skillDir}: missing SKILL.md`);
    errors++;
    continue;
  }

  const { name, description } = parseFrontmatter(content);

  if (!name) {
    console.error(`✗ ${skillDir}/SKILL.md: missing frontmatter "name"`);
    errors++;
  } else if (name !== skillDir) {
    console.error(`✗ ${skillDir}/SKILL.md: name "${name}" must match directory "${skillDir}"`);
    errors++;
  }

  if (!description) {
    console.error(`✗ ${skillDir}/SKILL.md: missing frontmatter "description"`);
    errors++;
  } else if (description.length < 20) {
    console.error(`✗ ${skillDir}/SKILL.md: description is too short (${description.length} chars)`);
    errors++;
  }

  if (!errors) {
    console.log(`✓ ${skillDir}`);
  }
}

if (errors > 0) {
  console.error(`\n${errors} error(s) found.`);
  process.exit(1);
} else {
  console.log(`\nAll skills valid.`);
}
