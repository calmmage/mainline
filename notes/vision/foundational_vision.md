# Foundational Vision

Mainline is a project command center that shows the active path through projects, tasks, and agents.

It is not primarily a chatbot, dashboard, or generic todo app. It is a structured work surface where complex projects become navigable, AI work becomes traceable, and the system is opinionated about what deserves attention now.

## Core Philosophy

The project borrows the discipline of RPG quest systems:

- Show the active few, not the total backlog.
- Use richer state than done/not-done.
- Reveal depth progressively instead of dumping the whole tree.
- Keep a clear mainline spine while allowing optional side paths.
- Give each meaningful task a short reason why it matters.
- Preserve history: what happened, when, by whom, and with what result.

The important idea is not game aesthetics. The important idea is information architecture: constrained focus, structured state, progressive disclosure, priority spine, and light narrative context.

## Product Shape

Mainline should manage real work across projects, repos, notes, and agents.

The first-class experience should include:

- A focused active-work view.
- A project/task hierarchy with arbitrary depth but curated views.
- Tables, tree views, timelines, buttons, command palette actions, and drag-and-drop organization.
- Manual workflows and AI-assisted workflows as peers.
- Agent runs launched from tasks or projects, with full history attached.
- Global chronology showing what happened across worlds, projects, tasks, chats, and agents.
- Dynamic hints from search, embeddings, related notes, previous runs, and open context.
- Collapsible sidebars for context, linked notes, agent controls, and suggestions.

## Vocabulary

The app can be called Mainline while quietly keeping the RPG insight underneath.

Preferred serious vocabulary:

- World or system: a repo, ecosystem, or large area of work.
- Project: a major area inside a world.
- Direction: a sustained branch of effort inside a project.
- Task: a meaningful unit of work.
- Objective: a concrete sub-action or acceptance item.
- Run: one human or AI attempt to move work forward.
- Event: a timestamped fact in a run or global chronology.
- Artifact: output from work, such as a note, file, decision, PR, summary, or report.
- Codex: knowledge/reference material.
- Mainline: the current active path through the work.

`Quest` remains a useful design metaphor and possible UI term, but it should not be forced everywhere. A quest, if used, means a task with context: why it matters, current state, objectives, linked history, and a next action.

## Conceptual Object Model

The model should be simple enough to hold everything without making every feature special-case its own schema.

```text
World
  Project
    Direction
      Task
        Objective

Run
  Event
  Artifact
```

Generalized form:

- Nodes represent durable work objects: world, project, direction, task, objective, note, decision, artifact.
- Edges represent relationships: depends on, blocks, related to, implements, spawned from, references file, created by run.
- Runs represent attempts to change state.
- Events represent what happened during a run or in the global chronology.
- Artifacts represent outputs worth keeping.

This keeps the system flexible enough for project planning, code work, agent orchestration, notes, decisions, and daily digests.

## State Model

Tasks should not be checkboxes with prose attached. They should be stateful objects.

Useful states:

- Available: known work, not active yet.
- Active: selected for current attention.
- In progress: being worked on now.
- Waiting: blocked on an external response or scheduled time.
- Blocked: cannot proceed until another issue is resolved.
- Done: completed and accepted.
- Failed or abandoned: intentionally stopped with history preserved.

Visibility is also state:

- Hidden or collapsed until relevant.
- Foregrounded when active.
- Archived when no longer useful for current attention.

## Agent And Chat Integration

AI work should not disappear into chat history.

Chats can be linked to worlds, projects, tasks, or runs. A chat can spawn a task when a useful piece of work appears. The spawned task should keep a source link, a context snapshot, and any extracted objectives.

Every agent button creates a run:

```text
Start from task/project/chat
Create run
Stream events
Produce artifacts and proposed state changes
Accept, edit, or reject changes
Keep the run linked forever
```

The agent is a template. The run is the historical fact.

Each run should capture:

- Triggering object and user intent.
- Context snapshot.
- Tool calls and important intermediate events.
- Files, notes, and data touched.
- Result artifacts.
- Proposed task/project updates.
- Approvals, rejections, and edits.

## Core Views

Initial views should prove the model before the product grows outward:

- Start New World: create a repo/system workspace from a template.
- Mainline: the active few, with main path and side paths separated.
- Project Tree: the deeper hierarchy, collapsed by default.
- Task Detail: body, objectives, linked notes/files, state, next action, and run history.
- Agent Console: launch agent runs, watch timelines, approve changes.
- Chronology: global event history across human work and AI work.
- Codex: knowledge, source notes, decisions, references, and imported material.
- Daily Digest: active work, stale branches, blockers, agent results, and suggested next moves.

## UX Principles

- The home surface should decide what matters now.
- Deep hierarchy is allowed, but the UI should reveal only relevant depth.
- Drag-and-drop should be used for ordering, grouping, linking, and moving work between directions.
- Buttons should launch clear actions: split into objectives, start run, link note, mark blocked, accept artifact.
- Creation flows should be short and structured, not blank-page-heavy.
- AI suggestions should appear where context is already being used: while typing, opening a view, reviewing stale work, or selecting related notes.
- Manual control remains primary. AI proposes and accelerates; accepted state is explicit.

## Design Direction

The look should be dense, sharp, calm, and serious. It may borrow from SkyUI-like clarity, command-center tools, Raycast, Linear, and technical dashboards, but it should avoid cartoonish game styling.

The likely implementation path remains a real desktop app using web UI inside a native shell, because the product needs rich text, trees, tables, command palettes, charts, file links, and agent timelines. Game and immediate-mode UI ideas are useful as inspiration for density and interaction, not necessarily as the main toolkit.

## Next Design Artifact

A Figma mockup is worthwhile after this foundation stabilizes. The first mockup should cover only the proving screens:

- Start New World.
- Mainline active view.
- Project tree.
- Task detail with objectives and linked context.
- Agent run timeline.
- Global chronology.

Do not mock a broad dashboard before the task/run model feels right.

## Source Discussions

- [Claude discussion](init_chat_claude.md)
- [Gemini discussion](init_chat_gemini.md)
- [ChatGPT discussion](init_chat_chatgpt.md)
