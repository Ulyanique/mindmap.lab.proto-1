import { describe, expect, it } from "vitest";
import { docToJSON, parseImport } from "./exporters";
import { createDoc, addChild, updateNode } from "./tree";
import { validateMapDoc, validateTreeData } from "./validation";

describe("import validation", () => {
  it("round-trips a valid map JSON and assigns a fresh document id", () => {
    // Build a valid fixture through the public tree operations.
    const initial = createDoc("Demo", "Idea");
    const [doc, childId] = addChild(initial, initial.root, { text: "Child" });
    const imported = parseImport(docToJSON(doc), "backup.json");
    expect(imported.name).toBe("Demo");
    expect(imported.id).not.toBe(doc.id);
    expect(imported.nodes[childId].text).toBe("Child");
  });

  it("rejects maps with a dangling child reference", () => {
    const doc = createDoc("Broken", "Root");
    const broken = {
      ...doc,
      nodes: {
        ...doc.nodes,
        [doc.root]: { ...doc.nodes[doc.root], children: ["missing"] },
      },
    };
    expect(() => validateMapDoc(broken)).toThrow(/связь|узел/i);
  });

  it("rejects unsupported SVG colors in imported map data", () => {
    const doc = createDoc("Broken", "Root");
    const [withChild, childId] = addChild(doc, doc.root, { text: "Branch" });
    const unsafe = updateNode(withChild, childId, { color: 'red\"><script>alert(1)</script>' });
    expect(() => validateMapDoc(unsafe)).toThrow(/цвет/i);
  });

  it("rejects malformed and excessively deep outline JSON", () => {
    expect(() => validateTreeData({ text: "not a tree", children: {} })).toThrow(/children/i);
    expect(() => validateTreeData({ text: 42, children: [] })).toThrow(/text/i);
    let deep: { text: string; children: unknown[] } = { text: "leaf", children: [] };
    for (let i = 0; i < 258; i++) deep = { text: "branch", children: [deep] };
    expect(() => validateTreeData(deep)).toThrow(/глубина/i);
  });
});
