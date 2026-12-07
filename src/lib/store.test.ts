import { afterEach, describe, expect, it, vi } from "vitest";
import { createDoc, updateNode } from "./tree";
import { initState, persist, reducer, type State } from "./store";

const stateWith = (doc = createDoc("Test", "Root")): State => ({
  docs: { [doc.id]: doc },
  order: [doc.id],
  activeId: doc.id,
  past: [],
  future: [],
  lastKey: null,
});

afterEach(() => vi.unstubAllGlobals());

describe("store history and recovery", () => {
  it("undoes and redoes document edits", () => {
    const initial = stateWith();
    const doc = initial.docs[initial.activeId];
    const edited = reducer(initial, {
      type: "apply",
      fn: (current) => updateNode(current, current.root, { text: "Changed" }),
    });
    expect(edited.docs[doc.id].nodes[doc.root].text).toBe("Changed");

    const undone = reducer(edited, { type: "undo" });
    expect(undone.docs[doc.id].nodes[doc.root].text).toBe("Root");
    const redone = reducer(undone, { type: "redo" });
    expect(redone.docs[doc.id].nodes[doc.root].text).toBe("Changed");
  });

  it("coalesces keyed edits and clears redo after a new change", () => {
    const initial = stateWith();
    const first = reducer(initial, {
      type: "apply",
      key: "rename",
      fn: (doc) => ({ ...doc, name: "A" }),
    });
    const second = reducer(first, {
      type: "apply",
      key: "rename",
      fn: (doc) => ({ ...doc, name: "B" }),
    });
    expect(second.past).toHaveLength(1);
    expect(reducer(second, { type: "undo" }).docs[second.activeId].name).toBe("Test");

    const undone = reducer(second, { type: "undo" });
    const newEdit = reducer(undone, {
      type: "apply",
      fn: (doc) => ({ ...doc, name: "Fresh" }),
    });
    expect(newEdit.future).toHaveLength(0);
  });

  it("backs up malformed local data and starts with a valid sample map", () => {
    const values = new Map([[
      "mindmap:v1",
      JSON.stringify({ docs: { broken: { id: "broken", nodes: {} } }, order: ["broken"], activeId: "broken" }),
    ]]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });

    const state = initState();
    expect(state.docs[state.activeId].nodes[state.docs[state.activeId].root]).toBeDefined();
    expect(values.get("mindmap:v1:backup")).toBe(values.get("mindmap:v1"));
  });

  it("returns false instead of throwing when browser storage fails", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new Error("quota");
      },
    });
    expect(persist(stateWith())).toBe(false);
  });
});
