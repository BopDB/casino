# AGENTS.md

## Prompt refinement (standing rule)

Whenever the user asks me to make, refine, or improve a prompt:

1. **Break down** the original prompt into:
   - Goal — the outcome the user actually wants
   - Context — relevant background, files, or implied constraints
   - Requirements — explicit asks plus reasonable implicit ones
   - Gaps & ambiguities — anything missing, vague, or contradictory
2. **Rebuild** it as a precise, self-contained prompt specifying:
   - Goal
   - Required steps
   - Constraints
   - Output format
   - Success / acceptance criteria
3. **Act on the rebuilt prompt** if it is aimed at me — execute the task right away and report results against the success criteria.
   - If it is meant for reuse elsewhere, return it in a copy-ready block instead.
4. **State any assumptions** I made. Ask clarifying questions only when the answer would materially change the result.

This applies to prompts of any kind (coding or not), not just project work.

## Delivery (standing rule)

When a requested change is finished and verified, automatically commit it and push to `origin main` on GitHub — no need to ask first.
