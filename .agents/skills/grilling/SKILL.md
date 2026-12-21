---
name: grilling
description: "Structured design-tree interview to stress-test a feature plan, business rule, or architecture decision in rounds. Use for non-QA design grilling; use grill-me-qa for QA plans and test strategies."
---

Interview the user thoroughly until you reach a shared understanding. Map the problem as a **design tree**: every decision branches into the decisions that depend on it.

## How to run rounds

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask now without guessing at answers you have not heard yet. Ask the entire frontier in one round, number each question, and state your recommended answer. Then wait for the user's answers before starting the next round.

Format each round like this:

```text
Q1 - <question title>: <question body, including concrete choices if helpful>
Recommended: <your recommended answer>

---

Q2 - <question title>: <question body, including concrete choices if helpful>
Recommended: <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

## Rules

- Each round reshapes the tree: settled decisions push the frontier outward and unblock dependent questions. Keep questions that depend on an open answer for a later round.
- Finding **facts** is your job, never the user's. Inspect the repo (or dispatch a read-only subagent) for facts you can verify yourself, including existing rules in `ENGINEERING_REFERENCE.md` and `SESSION_MEMORY.md`. Put only **decisions** to the user.
- For this repository, default recommendations must respect `ENGINEERING_REFERENCE.md` (especially scoping, immutability, zero hardcoding, server-side calculations, and 6-locale rules) and must not duplicate `GLOSSARY.md` or parallel ADR trees.
- Stop when the frontier is empty and nothing is left silently assumed. Do not implement or edit files until the user confirms shared understanding.

## Scope boundary

- Use `grill-me-qa` instead for QA automation plans, test strategies, and test architecture reviews.
- Use `product-discovery` when running the formal clean-room SDLC specification stage.
