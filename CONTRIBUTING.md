# Contributing

## Adding a new skill

1. Create a new directory under `skills/<skill-name>/`
2. Add a `SKILL.md` with the required frontmatter:

```markdown
---
name: your-skill-name
description: One clear sentence describing when the agent should use this skill.
---

# Skill Title

...content...
```

3. Optionally add `examples/`, `resources/`, or `scripts/` subdirectories
4. Test locally: `npx skills add ./skills/your-skill-name`
5. Submit a PR

## SKILL.md guidelines

- **`name`**: lowercase, hyphenated, matches the folder name
- **`description`**: written from the agent's perspective — when should it reach for this skill?
- **Content**: include concrete rules, patterns, and examples, not vague principles
- Keep each skill focused on one domain; split if it grows beyond ~300 lines

## Folder structure per skill

```
skills/<name>/
├── SKILL.md          # Required — main skill content
├── examples/         # Optional — sample code or prompts
├── resources/        # Optional — reference docs, checklists
└── scripts/          # Optional — helper scripts the skill references
```
