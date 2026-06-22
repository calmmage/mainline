# Mainline Alpha Flow

This Mermaid source is the FigJam/Figma-ready model for the first alpha. It exists here because the available Figma diagram tool requires a team/org plan key that is not exposed in this session.

```mermaid
flowchart LR
  W["World / Repo"] --> P["Project"]
  P --> D["Direction"]
  D --> T["Task"]
  T --> O["Objective"]
  T --> R["Run"]
  A["Automation"] --> R
  C["Chat / Agent Button"] --> R
  R --> E["Run Events"]
  R --> F["Artifacts"]
  R --> U["Proposed State Changes"]
  U -->|"accept"| T
  E --> G["Global Chronology"]
  F --> G
  T --> M["Mainline Active View"]
  P --> Q["Project Tree"]
```
