import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { MapDoc, MNode } from "../types";
import { computeLayout } from "./layout";

const rootId = "root";

function wideMap(branchCount: number, collapsed = false): MapDoc {
  const root: MNode = {
    id: rootId,
    text: "Central idea",
    parent: null,
    children: [],
    ...(collapsed ? { collapsed: true } : {}),
  };
  const nodes: Record<string, MNode> = { [rootId]: root };
  for (let i = 0; i < branchCount; i++) {
    const id = `branch-${i}`;
    root.children.push(id);
    nodes[id] = { id, text: `Branch ${i}`, parent: rootId, children: [], side: "r" };
  }
  return { id: "wide-map", name: "Wide map", root: rootId, nodes, layout: "both", updated: 0 };
}

const mockContext = {
  font: "",
  measureText: (text: string) => ({ width: text.length * 7 }),
};

beforeAll(() => {
  vi.stubGlobal("document", {
    createElement: () => ({ getContext: () => mockContext }),
  });
});

afterAll(() => vi.unstubAllGlobals());

describe("mind map layout", () => {
  it("computes bounded positions and one edge for every visible non-root node", () => {
    const layout = computeLayout(wideMap(1_500));
    expect(layout.order).toHaveLength(1_501);
    expect(layout.edges).toHaveLength(1_500);
    expect(Number.isFinite(layout.bounds.minX)).toBe(true);
    expect(Number.isFinite(layout.bounds.maxY)).toBe(true);
    expect(layout.nodes["branch-1499"].x).toBeGreaterThan(layout.nodes.root.x);
  });

  it("omits collapsed descendants while keeping the hidden-node count", () => {
    const layout = computeLayout(wideMap(1_500, true));
    expect(layout.order).toEqual([rootId]);
    expect(layout.edges).toHaveLength(0);
    expect(layout.nodes[rootId].hiddenCount).toBe(1_500);
  });
});
