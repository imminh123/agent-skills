import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SKILLS_DIR = join(import.meta.dirname, "..", "skills");

function parseFrontmatter(content: string) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return {};
  const result: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    result[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return result;
}

const skillDirs = readdirSync(SKILLS_DIR).filter((d) =>
  statSync(join(SKILLS_DIR, d)).isDirectory()
);

describe("skills", () => {
  it("should have at least one skill", () => {
    expect(skillDirs.length).toBeGreaterThan(0);
  });

  for (const skillDir of skillDirs) {
    describe(skillDir, () => {
      const skillMdPath = join(SKILLS_DIR, skillDir, "SKILL.md");
      let content: string;

      it("has a SKILL.md file", () => {
        content = readFileSync(skillMdPath, "utf-8");
        expect(content).toBeTruthy();
      });

      it("has valid frontmatter", () => {
        content = readFileSync(skillMdPath, "utf-8");
        const fm = parseFrontmatter(content);
        expect(fm.name, "frontmatter must have 'name'").toBeTruthy();
        expect(fm.description, "frontmatter must have 'description'").toBeTruthy();
      });

      it("name matches directory", () => {
        content = readFileSync(skillMdPath, "utf-8");
        const fm = parseFrontmatter(content);
        expect(fm.name).toBe(skillDir);
      });

      it("has non-trivial content", () => {
        content = readFileSync(skillMdPath, "utf-8");
        expect(content.length).toBeGreaterThan(500);
      });

      it("has no unclosed code fences", () => {
        content = readFileSync(skillMdPath, "utf-8");
        const fences = (content.match(/^```/gm) ?? []).length;
        expect(fences % 2).toBe(0);
      });
    });
  }
});
