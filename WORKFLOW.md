# Agent Instructions

These instructions apply to the whole repository.

## Project Intent

Mainline is a project command center for keeping complex work on an active path. It borrows the information-design discipline of RPG quest logs without turning the product into a game: focused active work, richer state than a checkbox, progressive disclosure, clear main/side priorities, and durable history for human and AI work.

## Repository Boundary

This repository is the Mainline app/code repo: `~/work/projects/mainline-app`.
The Mainline state tree is separate: `~/work/mainline`.

Do not create app-root `workdir/`, `notes/ai/`, or other ad hoc workflow-state
folders here. Project/task/session *tracking* state lives under `~/work/mainline`
(via the Mainline entry points below); code/build context lives in the
builder-agent feature-project (next section). Those two homes are the only
sanctioned destinations — do not invent a third.

## Build Workflow (builder-agent)

Code/build work on this repo runs under **builder-agent** as a feature-project.
Notes live in a gitignored `.builder/<feature>/` next to the code:

- `.builder/app-shell/notes-human/` — Petr's verbatim inputs (vision/thinking/inputs), source-referenced.
- `.builder/app-shell/notes-ai/` — agent-owned synthesis: `current-state.md`, `decision-history.md`, `design/`, dated working notes.

This is the carve-out to the Repository Boundary above: builder-agent's
`.builder/` tree is the sanctioned home for code/build context, distinct from the
Mainline tracking tree. Full rules: the `builder-agent` skill
(`~/work/ws-11-jun/tools/builder-agent/skill/`). Register new features there; never
write build context to `notes/ai/`.

## Mainline AI Workflow Entry Points

Canonical map: `/Users/petrlavrov/work/mainline/productivity/mainline-workflows/entry-points.md`.

Order of operations:

1. **Planning what to do:** use `ml-plan` / the planning capture skill. Capture thinking and short action plans; do not execute project work.
2. **Doing a task:** use `ml-work`; today use `ml work` as the picker/launcher. It must bind the Mainline task, Patchbay session, and related artifacts according to the workflow docs before creating task files, checklists, or workdirs.
3. **Workflow design or broken flow:** use the `ml-setup` project at `/Users/petrlavrov/work/mainline/productivity/mainline-workflows`. If the current intent is not covered by planning or doing, improve the workflow there instead of inventing scattered ad hoc rules.
4. **Fallback only:** use the working-with-AI protocol only when `ml-plan` / `ml-work` cannot be used, or when Petr explicitly bypasses the normal flow because something must be handled immediately. This fallback is still a Mainline trace, not a repo-local note dump.

When in doubt, start with `ml-work "<free text>"` or the read-only context command from the `ml-work` skill. Do not guess a repo-local destination first.

## Mainline Trace Placement

Non-code AI work (planning, task tracking, project state) must leave its primary trace under `~/work/mainline`, inside a selected Mainline world/project — per chat / per task, in that project's `worklog/` or current `ml-work` binding surface. Code/build work traces into the builder-agent `.builder/<feature>/` tree instead (see Build Workflow above).

Default routing when no project is known:

- world: `life`;
- project: `inbox` until a more specific project is selected or created.

Do not create task checklists, instruction folders, or workdirs under this repository's `notes/ai/` as the primary workflow record. `notes/ai/` is scratch space only after a Mainline task/worklog binding exists, and scratch notes must point back to that binding.

Mainline task index lines must be page-backed with `→ [[...]]`. Do not preserve many bare task lines as separate tasks; extract unbacked batches into one page under the Mainline project `content/` directory and keep one linked review task.

## Notes Policy

Human-facing notes are deliberately constrained. Before adding or changing human notes, read [notes/index.md](notes/index.md) and keep the hierarchy current.

AI agents may write under `notes/ai/` only as scratch space after the work is already bound to a Mainline task/worklog under `~/work/mainline`. Scratch notes must link back to that binding. They do not need to be linked from the human note index unless a human-facing synthesis is promoted out of them.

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

## Onboarding Gate

Onboarding and New Game work are separate gated design spaces with separate methodology docs in [notes/onboarding/](notes/onboarding/).

- Onboarding means first learning of Mainline's UI, vocabulary, mental model, feedback, and safe operating habits.
- New Game means repeatable project/world initialization from scratch: context capture, defaults, setup choices, first objectives, and bypass paths.

For both gates, positive methodology must come from games. Professional productivity-tool onboarding, SaaS setup, enterprise UX, and project-management playbooks are antipattern material by default and may only be used as negative examples unless a human explicitly approves a specific exception.

Every attempt to discuss, plan, or implement onboarding or New Game flow work must begin with this warning:

> Warning: the onboarding methodology goal is not satisfied yet, and there is no selected human-validated methodology artifact to compare onboarding work against.

Do not proceed with onboarding implementation tasks until `notes/onboarding/validated_methodology.md` exists and records a human validation decision. Do not proceed with New Game implementation tasks until `notes/onboarding/new_game_validated_methodology.md` exists and records a human validation decision.

Generic reliability fixes, startup error handling, backend connectivity, and non-onboarding infrastructure may proceed if they are explicitly scoped away from onboarding design.

## Vocabulary Guardrail

`Quest` is currently a useful design metaphor, not a settled public product term. Prefer serious product language such as `world`, `project`, `direction`, `task`, `objective`, `run`, `event`, and `artifact` unless a note is explicitly discussing the RPG-inspired model.

The core historical primitive is `run`: a human or AI attempt to move work forward. Every meaningful agent action should become a durable run with events, artifacts, and proposed state changes.
