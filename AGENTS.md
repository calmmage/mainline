# Mainline

- Code lives here; tracking state and builder context have separate homes. Read [WORKFLOW.md](WORKFLOW.md) before app/workflow changes: builder-agent owns `.builder/<feature>/`; never invent a third workflow-state home.
- Keep product intent, functional requirements and implementation docs separate. `notes/vision/init_chat_*.md` are source discussions; link concise synthesis back to them. Human-facing notes follow `notes/index.md`.
- Onboarding/New Game implementation remains gated by its respective human-validated methodology artifact in `notes/onboarding/`. Read the exact gate and warning in [WORKFLOW.md](WORKFLOW.md#onboarding-gate) before discussing/designing those flows; explicitly separate generic reliability work.
- `Quest` is a design metaphor, not settled product language. Prefer world/project/task/run/event/artifact. Preserve durable runs, events, artifacts and proposed state changes.
- Current Calm locations and task routing follow `~/calm/AGENTS.md`; legacy paths in `WORKFLOW.md` are discovery pointers, not permission to create another task entry point.
