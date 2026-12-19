---
name: handoff
description: "Compact the current conversation into a temporary handoff file so a fresh or parallel agent can continue the work without polluting the repo. Use when switching sessions, splitting work, or handing off context."
---

Write a handoff document summarizing the current conversation so a fresh agent can continue the work. Save it to the OS temporary directory (`%TEMP%` on Windows, else `$TMPDIR` or `/tmp`), not inside the repository workspace.

## Contents

- **Timestamp and staleness warning**: Start with the current date and time, and note that every claim was true at that moment but may have moved on. Instruct the next agent to verify git state (branch, status, commits) before acting.
- **Goal and current state**: What the user requested, what is finished, what is verified, and what remains open or blocked.
- **Key decisions and constraints**: Active decisions made in this session and binding repo docs to follow (for this repo: `AGENTS.md`, `ENGINEERING_REFERENCE.md`, and `SESSION_MEMORY.md`).
- **Suggested skills**: List the relevant installed skills (by name and `SKILL.md` path if known) the next agent should read before continuing.
- **References instead of duplication**: Do not duplicate content already captured in repo files, specs, diffs, commits, `ENGINEERING_REFERENCE.md`, or `SESSION_MEMORY.md`. Reference them by path, line range, or commit SHA.
- **Redaction**: Redact any sensitive information such as API keys, tokens, passwords, connection strings, or personally identifiable information.

## Boundaries

- Do not replace `SESSION_MEMORY.md`; this skill creates a short-lived task handoff in the temp directory for the immediate next agent.
- If the user passed focus instructions for the next session, tailor the handoff to that focus.
