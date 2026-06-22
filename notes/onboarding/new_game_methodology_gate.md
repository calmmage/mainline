# New Game Methodology Gate

Warning: the onboarding methodology goal is not satisfied yet, and there is no selected human-validated methodology artifact to compare onboarding work against.

<div style="border: 3px solid gold; border-radius: 8px; padding: 16px; margin: 16px 0;">
<strong>GOLDEN GATE GOAL</strong><br>
Define and validate a game-derived methodology for Mainline's "New Game" experience: each new project/world should start from scratch with a strong initialization procedure, meaningful setup choices, useful defaults, staged reveal of project structure, and freedom for experienced users to bypass guided steps. Do not proceed with New Game tasks until this goal is satisfied and a specific human-validated methodology artifact is saved.
</div>

## Scope

This gate is about repeatable project/world initialization. It is not the same as teaching the UI to a first-time user.

Positive methodology must come from games: new game flows, campaign setup, character creation, starting zones, mission selection, world-state setup, difficulty selection, loadout choice, and first objective selection. Professional project-management kickoff methods, SaaS setup wizards, and enterprise configuration flows are antipattern material by default. They may be referenced only as negative examples or failure modes to avoid.

It should answer:

- what context must be captured before a world is useful;
- which setup decisions must be made immediately and which should be deferred;
- how to create the first project, directions, tasks, objectives, and initial runs;
- how templates, suggestions, repo detection, and AI assistance help without stealing agency;
- how an experienced user bypasses or compresses the flow;
- how the new world reaches a clear playable/workable starting state.

## Required Artifact

The gate is satisfied only when `notes/onboarding/new_game_validated_methodology.md` exists and states:

- the selected first-run or new-game methodology;
- how project initialization, context capture, defaults, agency, bypass, setup pacing, and reward/feedback are evaluated;
- the concrete acceptance criteria for Mainline world creation;
- the human validation decision and date.

Until that file exists, New Game work may only create or refine the gate, gather candidate sources, or fix unrelated startup reliability issues.

## Design Target

The eventual first-run flow should feel like starting a new game without turning Mainline into a toy:

- a clear beginning;
- a small number of visible first actions;
- gradual reveal of project, direction, task, objective, run, and chronology concepts;
- bypass paths for users who already know what they want;
- preserved seriousness and density once the world is established.

## Compliance Loop

After every meaningful chunk of New Game work, compare the result against the validated methodology and fix the highest-impact gap before broadening scope.
