import { describe, expect, it, vi } from "vitest";
import type { MapDoc, MNode } from "../types";
import { computeLayout } from "./layout";

const context = {
  font: "",
  measureText: (text: string) => ({ width: text.length * 7 }),
};
vi.stubGlobal("document", {
  createElement: () => ({ getContext: () => context }),
});

function wideMap(size: number): MapDoc {
  const root: MNode = {
    id: "root",
    text: "Central idea",
    parent: null,
    children: [],
  };
  const nodes: Record<string, MNode> = { root };
  for (let i = 0; i < size; i++) {
    const id = `branch-${i}`;
    root.children.push(id);
    nodes[id] = { id, text: `Branch ${i}`, parent: "root", children: [], side: i % 2 ? "l" : "r" };
  }
  return { id: "benchmark", name: "Benchmark", root: "root", nodes, layout: "both", updated: 0 };
}

const doc = wideMap(5_000);
describe("wide-map layout benchmark", () => {
  it("computes layout for 5,000 visible nodes and reports elapsed time", () => {
    const started = performance.now();
    const layout = computeLayout(doc);
    const elapsedMs = performance.now() - started;
    console.info(`computeLayout(5,000 nodes): ${elapsedMs.toFixed(1)} ms`);
    expect(layout.order).toHaveLength(5_001);
    expect(layout.edges).toHaveLength(5_000);
  });
});
