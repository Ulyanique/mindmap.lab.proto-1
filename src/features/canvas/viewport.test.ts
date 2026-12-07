import { describe, expect, it } from "vitest";
import { fitView, pinchView, screenToWorld, zoomViewAt } from "./viewport";

describe("canvas viewport transforms", () => {
  it("fits bounds into the viewport while centering the diagram", () => {
    const view = fitView({ minX: -100, minY: -50, maxX: 300, maxY: 150 }, { width: 800, height: 600 });
    expect(view.k).toBe(1.2);
    expect(view.x + 100 * view.k).toBeCloseTo(400);
    expect(view.y + 50 * view.k).toBeCloseTo(300);
  });

  it("preserves the world point under the cursor when zooming", () => {
    const initial = { x: 20, y: -10, k: 1 };
    const cursor = { x: 175, y: 260 };
    const before = screenToWorld(cursor, initial);
    const afterView = zoomViewAt(initial, 1.5, cursor);
    expect(screenToWorld(cursor, afterView)).toEqual(before);
  });

  it("keeps a world anchor under the moving center during pinch zoom", () => {
    const start = { x: 10, y: 20, k: 1 };
    const anchor = { x: 100, y: 80 };
    const startCenter = { x: 110, y: 100 };
    const currentCenter = { x: 180, y: 150 };
    const next = pinchView(start, anchor, currentCenter, 2);
    expect(next).toEqual({ x: -20, y: -10, k: 2 });
    expect(screenToWorld(currentCenter, next)).toEqual(anchor);
    expect(screenToWorld(startCenter, start)).toEqual(anchor);
  });
});
