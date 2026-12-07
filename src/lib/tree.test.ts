import { describe, expect, it } from "vitest";
import {
  addChild,
  addSibling,
  createDoc,
  deleteNode,
  duplicateNode,
  moveNode,
  revealNode,
  toTree,
} from "./tree";

describe("tree operations", () => {
  it("adds children and distributes root branches across sides", () => {
    let doc = createDoc("Map", "Idea");
    const [withFirst, first] = addChild(doc, doc.root, { text: "First" });
    doc = withFirst;
    const [withSecond, second] = addChild(doc, doc.root, { text: "Second" });
    doc = withSecond;
    expect(doc.nodes[doc.root].children).toEqual([first, second]);
    expect(doc.nodes[first].side).toBe("r");
    expect(doc.nodes[second].side).toBe("l");
  });

  it("inserts siblings at the requested position and inherits root side", () => {
    let doc = createDoc("Map", "Idea");
    const [firstDoc, first] = addChild(doc, doc.root, { text: "First", side: "l" });
    const [secondDoc, second] = addChild(firstDoc, doc.root, { text: "Second", side: "l" });
    doc = secondDoc;
    const [next, inserted] = addSibling(doc, second, false);
    expect(next.nodes[next.root].children).toEqual([first, inserted, second]);
    expect(next.nodes[inserted].side).toBe("l");
  });

  it("deletes a complete subtree and returns a nearby selection", () => {
    let doc = createDoc("Map", "Idea");
    let added = addChild(doc, doc.root, { text: "Branch" });
    doc = added[0];
    const branch = added[1];
    added = addChild(doc, branch, { text: "Leaf" });
    doc = added[0];
    const leaf = added[1];
    added = addChild(doc, doc.root, { text: "Sibling" });
    doc = added[0];
    const sibling = added[1];

    const [next, selection] = deleteNode(doc, branch);
    expect(next.nodes[branch]).toBeUndefined();
    expect(next.nodes[leaf]).toBeUndefined();
    expect(next.nodes[next.root].children).toEqual([sibling]);
    expect(selection).toBe(sibling);
  });

  it("reorders nodes, reparents them, and refuses cycles", () => {
    let doc = createDoc("Map", "Idea");
    let result = addChild(doc, doc.root, { text: "A" });
    doc = result[0];
    const a = result[1];
    result = addChild(doc, doc.root, { text: "B" });
    doc = result[0];
    const b = result[1];
    result = addChild(doc, a, { text: "Leaf" });
    doc = result[0];

    const reordered = moveNode(doc, b, doc.root, 0);
    expect(reordered.nodes[doc.root].children[0]).toBe(b);
    const nested = moveNode(reordered, b, a);
    expect(nested.nodes[b].parent).toBe(a);
    expect(moveNode(nested, a, b)).toBe(nested);
  });

  it("duplicates a full branch with fresh node IDs", () => {
    let doc = createDoc("Map", "Idea");
    let result = addChild(doc, doc.root, { text: "Branch" });
    doc = result[0];
    const branch = result[1];
    result = addChild(doc, branch, { text: "Leaf" });
    doc = result[0];
    const originalLeaf = result[1];

    const [next, copy] = duplicateNode(doc, branch);
    const copyLeaf = next.nodes[copy].children[0];
    expect(next.nodes[copy].text).toBe("Branch");
    expect(next.nodes[copyLeaf].text).toBe("Leaf");
    expect(copy).not.toBe(branch);
    expect(copyLeaf).not.toBe(originalLeaf);
    expect(toTree(next, copy).children[0].text).toBe("Leaf");
  });

  it("reveals collapsed ancestors without creating a new document when already open", () => {
    let doc = createDoc("Map", "Idea");
    let result = addChild(doc, doc.root, { text: "Parent" });
    doc = result[0];
    const parent = result[1];
    result = addChild(doc, parent, { text: "Child" });
    doc = result[0];
    const child = result[1];
    doc = { ...doc, nodes: { ...doc.nodes, [parent]: { ...doc.nodes[parent], collapsed: true } } };

    const revealed = revealNode(doc, child);
    expect(revealed.nodes[parent].collapsed).toBe(false);
    expect(revealNode(revealed, child)).toBe(revealed);
  });
});
