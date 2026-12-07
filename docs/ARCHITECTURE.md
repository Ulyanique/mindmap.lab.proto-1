# Architecture

## Current architecture

The current release is a client-only React application. `App.tsx` composes the editor, owns cross-feature state, and coordinates commands. Components render the canvas, map list/outline, toolbar, and inspector. Pure helpers in `src/lib/` own tree operations, layout, validation, import/export, and persistence. Maps and preferences are stored in browser `localStorage`.

The current document contract is a rooted tree (`MapDoc` with `nodes`, `parent`, and ordered `children`). It supports useful mind-map editing, but it is not yet a general graph model. The product must not silently reinterpret arbitrary cyclic or multi-parent graphs as trees.

Viewport transforms are isolated under `src/features/canvas/viewport.ts`; this module is deliberately pure so mouse, touch, pen, resize, and fit behavior can share the same tested math. Pointer capture, pan/pinch state, and node drag/drop now live in `src/features/canvas/useCanvasGestures.ts`, leaving `Canvas.tsx` to compose rendering with the feature hook.

## Target module boundaries

```text
src/
  app/                 application shell, routing, global preferences
  features/
    editor/            selected document, commands, keyboard map
    canvas/            viewport, gestures, rendering, spatial hit testing
    outline/           virtual tree/graph navigation
    inspector/         typed node/edge property editors
    search/             query parsing and result navigation
    import-export/      format adapters and file workflows
  domain/
    graph/              graph invariants, commands, selectors
    content/            typed information blocks and validators
    schema/             format versions and migrations
  infrastructure/
    persistence/        localStorage/IndexedDB adapters, backup and quota policy
  components/           design-system primitives shared across features
```

This is a destination, not a demand to move every file at once. Migrate one cohesive capability at a time, keep imports one-directional, and preserve tests at each step.

## Dependency rules

1. Domain modules do not import React, DOM APIs, or UI components.
2. Feature modules may use domain APIs and shared components, but domain code never imports a feature.
3. UI components emit typed intents; domain commands enforce invariants and return updated state.
4. Persistence and file formats are adapters around versioned domain data; components do not write storage directly.
5. Expensive layout and hit testing operate on immutable snapshots and are profiled before introducing workers or incremental caches.

## Future graph/data contract

A general graph workspace needs separate concepts for nodes, edges, and content. Candidate shape (not a shipped API):

```ts
interface GraphDocument {
  format: "mindmap-graph";
  schemaVersion: number;
  id: string;
  name: string;
  nodes: Record<string, GraphNode>;
  edges: Record<string, GraphEdge>;
  views: Record<string, GraphView>;
}
```

Nodes should carry a stable ID, a declared content type, validated typed payloads, and optional extension metadata. Edges should have their own IDs, source/target IDs, a declared relation type, and optional attributes. Layout, collapse state, and viewport belong to a view, not the semantic graph. The initial migration should map the current parent-child tree into one directed edge per child while preserving ordering and root-side metadata.

Before adopting this schema, specify cycle policy, multi-parent semantics, deletion behavior, layout projections, unknown extension handling, and forward/backward compatibility. Every schema change needs migration fixtures and import/export round-trip tests.

## Touch and viewport contract

The viewport is a transform over world coordinates. Fit, pointer-centered zoom, and pinch all use pure transform helpers. A resize should refit only while the user remains in fit mode; a manually panned/zoomed view should keep its scale and only keep the selected item reachable. Touch interactions use Pointer Events with large controls, no hover-only actions, and an accessible keyboard route for every core command.

Context commands are composed at the application boundary from the current target (node, map, or canvas). Keep primary actions visible, gate structurally invalid actions, and place less frequent operations in labeled submenus. The same menu must be reachable by pointer, keyboard, and touch-sized toolbar access; it is a discoverability layer over existing commands, not a second source of domain behavior.
