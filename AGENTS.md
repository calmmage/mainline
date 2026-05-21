# Agent Instructions

These instructions apply to the whole repository.

## Project Intent

Mainline is a project command center for keeping complex work on an active path. It borrows the information-design discipline of RPG quest logs without turning the product into a game: focused active work, richer state than a checkbox, progressive disclosure, clear main/side priorities, and durable history for human and AI work.

## Notes Policy

Human-facing notes are deliberately constrained. Before adding or changing human notes, read [notes/index.md](notes/index.md) and keep the hierarchy current.

AI agents may write freely under `notes/ai/`. These notes are scratch space for exploration, plans, handoffs, and temporary reasoning. They do not need to be linked from the human note index unless a human-facing synthesis is promoted out of them.

Human notes must follow these rules:

- Every main human-facing note is reachable from `notes/index.md`, directly or through a local folder index.
- If a folder grows beyond a few notes, add or update that folder's `index.md` instead of expanding the root index endlessly.
- Each note has one clear place in the hierarchy. Avoid duplicate competing notes for the same concept.
- Each note starts with the main point, then short supporting sections and links to related details.
- Keep notes concise. Preserve raw transcripts or long source material only when clearly marked as source material.
- Link related key concepts where they matter, not everywhere they appear.

## Doc Boundaries

Keep these categories distinct:

- Desires and concepts: what the product should feel like, why it exists, vocabulary, philosophy, user intent.
- Functional requirements: observable behavior, user flows, acceptance criteria, UI states, permissions, and expected outputs.
- Technical docs: implementation choices, architecture, schemas, APIs, storage, deployment, and code-level decisions.

Do not bury technical implementation inside vision notes. Do not let technical docs redefine the product philosophy. If a note crosses categories, split it or link to the appropriate companion note.

## Working With Source Discussions

The files in `notes/vision/init_chat_*.md` are source discussions. Use them as raw input, not as the maintained product spec. When extracting from them, produce a concise synthesis and link back to the source discussion.

## Vocabulary Guardrail

`Quest` is currently a useful design metaphor, not a settled public product term. Prefer serious product language such as `world`, `project`, `direction`, `task`, `objective`, `run`, `event`, and `artifact` unless a note is explicitly discussing the RPG-inspired model.

The core historical primitive is `run`: a human or AI attempt to move work forward. Every meaningful agent action should become a durable run with events, artifacts, and proposed state changes.
