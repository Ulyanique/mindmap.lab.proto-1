# Changelog

All notable user-visible changes are recorded here. This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Responsive viewport fitting that adapts when side panels change the canvas size while preserving deliberate zoom and pan.
- Two-pointer pinch zoom, single-pointer canvas pan, touch-friendly mobile drawers, and larger touch targets.
- Architecture, contributor, product roadmap, and CI-template documentation.
- Pure viewport transform helpers and regression tests for resize-fit behavior.
- A canvas gesture hook for pointer pan, pinch zoom, and node drag/drop, with interaction tests for pan and pinch.
- A context-sensitive, keyboard-accessible actions menu for nodes, maps, and the canvas, with progressive disclosure and mobile toolbar access.
- A responsive mobile action bar with only the selected node's applicable high-frequency actions.

### Changed
- Project metadata now identifies the pre-1.0 product version and minimum supported Node runtime.
- The file menu now renders in a viewport-level layer so the scrolling toolbar cannot clip or cover it.

## [0.1.0] - 2026-12-07

### Added
- Browser-based mind map editing with multiple maps, keyboard navigation, undo/redo, search, and import/export.
- Local browser persistence, tree validation, accessible outline navigation, and initial large-map rendering optimizations.
