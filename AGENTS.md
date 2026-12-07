# Contributor and agent guide

## Product direction

Mind Map is a local-first editor that is evolving from a tree-based mind map into a modular graph workspace for many kinds of information. Do not describe the current tree model as a general graph database: arbitrary node types, multi-parent graphs, attachments, collaboration, and sync are roadmap items until implemented and tested.

## Repository map

- `src/App.tsx` — application composition and cross-feature state; keep this as orchestration, not a home for new domain algorithms.
- `src/components/` — reusable UI and the current editor shell.
- `src/features/<feature>/` — feature-owned behavior and UI. Put new feature-specific modules here; canvas transform math lives in `src/features/canvas/`.
- `src/lib/` — pure domain operations, validation, serialization, layout, and storage logic.
- `src/types.ts` — shared domain types. Prefer feature-local types until they are genuinely shared.
- `docs/` — architecture decisions and implementation guidance.

When extending the product, separate domain logic, persistence, interaction state, and presentation. Prefer small typed modules and pure functions. Avoid adding unrelated responsibilities to `App.tsx` or `Canvas.tsx`.

## Quality bar

- TypeScript strict mode must pass: `npx tsc --noEmit`.
- Add or update tests for behavior changes: `npm test`.
- Run `npm run build`; use `npm run bench:layout` for layout/rendering changes.
- Keep unit tests deterministic. Performance numbers are diagnostic, not hard CI thresholds.
- Interactive controls need accessible names, visible focus, keyboard equivalents, and touch-friendly hit areas (aim for at least 44 CSS px on small screens).
- Context menus should be target-aware (node, map, canvas), omit or disable impossible actions, keep common actions visible, and progressively reveal secondary actions in labeled groups. Preserve right-click, keyboard, and touch-toolbar access.
- Support mouse, touch, and pen through Pointer Events where possible. Do not make essential actions hover-only.
- Preserve user zoom/pan when resizing unless the viewport is still in fit mode; avoid surprising state resets.
- Validate imported and persisted data at trust boundaries. Add migrations when changing durable schemas.
- Keep all generated build and dependency output out of Git.

## Versioning and release notes

Use Semantic Versioning. While the product is pre-1.0, breaking changes may increment the minor version; patches should remain backward-compatible. Record user-visible changes under `Unreleased` in `CHANGELOG.md`. Update the package version and add a dated changelog section only when preparing a release; do not create tags or publish packages unless explicitly requested.

Persisted document formats need an explicit format/schema version and tested migration path before incompatible changes ship. Imported files should remain portable and must not require access to this repository or a server.

## GitHub Actions convention

**Never create or edit files inside `.github/workflows/`.** Store workflow templates under `.github/workflows-updates/`. The user manually moves a template into `.github/workflows/` when they want GitHub to activate it.
