import { describe, expect, it } from "vitest";
import { docToMarkdown, parseOutline } from "./outline";
import { createDoc, addChild } from "./tree";
import { parseImport } from "./exporters";

describe("outline import and export", () => {
  it("parses indented lists into a forest with the expected parent relationships", () => {
    const forest = parseOutline("- First\n  - Child\n    - Grandchild\n- Second\n");
    expect(forest.map((node) => node.text)).toEqual(["First", "Second"]);
    expect(forest[0].children[0].text).toBe("Child");
    expect(forest[0].children[0].children[0].text).toBe("Grandchild");
  });

  it("round-trips a document through Markdown and outline parsing", () => {
    let doc = createDoc("Map", "Central idea");
    let result = addChild(doc, doc.root, { text: "Branch" });
    doc = result[0];
    result = addChild(doc, result[1], { text: "Leaf" });
    doc = result[0];

    const imported = parseImport(docToMarkdown(doc), "roundtrip.md");
    expect(imported.nodes[imported.root].text).toBe("Central idea");
    const branch = imported.nodes[imported.root].children[0];
    expect(imported.nodes[branch].text).toBe("Branch");
    expect(imported.nodes[imported.nodes[branch].children[0]].text).toBe("Leaf");
  });

  it("rejects empty and oversized imports", () => {
    expect(() => parseImport("  \n", "empty.txt")).toThrow(/пуст/i);
    expect(() => parseImport("x".repeat(10 * 1024 * 1024 + 1), "large.txt")).toThrow(/10 МБ/i);
  });
});
