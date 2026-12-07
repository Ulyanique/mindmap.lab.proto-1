# Product roadmap

This roadmap is directional, not a promise that every feature will ship. The product should grow through testable releases rather than one large rewrite. Scope changes should be recorded here and in `CHANGELOG.md` when user-visible.

## Now — reliable responsive editor foundation

- [x] Validate imported trees and saved documents; protect SVG export and surface save failures.
- [x] Add core unit tests, UI accessibility tests, and a repeatable wide-map layout smoke benchmark.
- [x] Add canvas viewport culling and virtualized outline rows.
- [x] Refit maps when a still-fit canvas changes size; preserve deliberate zoom and pan.
- [x] Establish mobile panel behavior, touch targets, pinch zoom, and one-finger canvas navigation.
- [x] Extract pure viewport transforms into a feature module and document the target architecture.
- [x] Move pointer gesture orchestration into a focused canvas feature hook and cover pan/pinch interactions.
- [x] Add a contextual command menu with object-aware actions, progressive disclosure, keyboard support, and a mobile entry point.
- [ ] Continue decomposing the editor shell into feature-owned interaction and presentation modules.

## Next — editing that feels native on touch devices

- [ ] Test real viewport presets: narrow phone, large phone, tablet portrait/landscape, laptop, and desktop.
- [x] Add a compact mobile action bar for high-frequency actions that apply to the selected node.
- [ ] Add gesture hints and test one-handed common tasks on real phone/tablet viewport presets.
- [ ] Add touch-safe node selection, drag handles, context actions, undo/redo, and keyboard/screen-reader parity.
- [x] Add interaction-level regression tests for resize/fit, pan/pinch, and mobile-vs-desktop panel transitions.

## Foundation — durable, extensible graph model

- [ ] Replace the implicit tree-only document contract with a versioned graph schema: stable node IDs, typed edges, metadata, and explicit root/entry points.
- [ ] Define cycle, self-edge, multiple-parent, deletion, and layout behavior instead of inheriting tree assumptions.
- [ ] Add schema migrations and round-trip fixtures before changing the persisted format.
- [ ] Keep tree mind maps as a first-class view over the graph model for backward compatibility.

## Information types and extensibility

- [ ] Introduce a typed content-block model for text, links, tasks, references, structured values, and future media.
- [ ] Define validation and serialization per content type; store large binary assets in IndexedDB rather than localStorage.
- [ ] Add tags, filtering, typed edge labels, custom node properties, and richer export/import contracts.
- [ ] Design a constrained extension API only after core data and security boundaries are stable.

## Scale, persistence, and collaboration

- [ ] Move larger documents and binary assets to IndexedDB with explicit quotas, backup/restore, and migration tests.
- [ ] Profile representative broad, deep, and highly connected graphs on desktop and mobile; optimize measured hot paths.
- [ ] Add undo-history memory budgets and incremental layout only where profiling justifies it.
- [ ] Consider optional sync/collaboration after local durability, conflict semantics, and privacy model are defined.

## Release gates

- Tests, strict type-check, and production build pass.
- Schema changes include migration and import/export round-trip coverage.
- Touch flows work without hover, fit the active viewport, and have accessible keyboard alternatives.
- No workflow is activated automatically from `.github/workflows-updates/`; the user handles the manual move.
