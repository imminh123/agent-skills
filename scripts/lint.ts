#!/usr/bin/env node
/**
 * Lints SKILL.md files for content quality — line length, broken code fences, etc.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SKILLS_DIR = join(import.meta.dirname, "..", "skills");
const MAX_LINE_LENGTH = 120;

let warnings = 0;

for (const skillDir of readdirSync(SKILLS_DIR)) {
  const skillPath = join(SKILLS_DIR, skillDir);
  if (!statSync(skillPath).isDirectory()) continue;

  const skillMd = join(skillPath, "SKILL.md");
  let content: string;
  try {
    content = readFileSync(skillMd, "utf-8");
  } catch {
    continue;
  }

  const lines = content.split("\n");
  let inCodeFence = false;
  let openFences = 0;

  lines.forEach((line, i) => {
    const lineNum = i + 1;

    if (line.startsWith("```")) {
      if (inCodeFence) {
        openFences--;
        inCodeFence = false;
      } else {
        openFences++;
        inCodeFence = true;
      }
    }

    if (!inCodeFence && line.length > MAX_LINE_LENGTH) {
      console.warn(`⚠ ${skillDir}/SKILL.md:${lineNum}: line exceeds ${MAX_LINE_LENGTH} chars (${line.length})`);
      warnings++;
    }
  });

  if (openFences !== 0) {
    console.warn(`⚠ ${skillDir}/SKILL.md: unclosed code fence`);
    warnings++;
  }
}

if (warnings > 0) {
  console.warn(`\n${warnings} warning(s).`);
} else {
  console.log("No lint issues found.");
}
