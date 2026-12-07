// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import Sidebar from "./Sidebar";
import { addChild, createDoc } from "../lib/tree";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setupSidebar() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null as never);
  const initial = createDoc("Test map", "Root idea");
  const [doc, child] = addChild(initial, initial.root, { text: "First branch" });
  const onSelect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const view = render(
    <Sidebar
      docs={[doc]}
      activeId={doc.id}
      doc={doc}
      selected={doc.root}
      onOpen={vi.fn()}
      onNew={vi.fn()}
      onDuplicate={vi.fn()}
      onDelete={vi.fn()}
      onImport={vi.fn()}
      onSelect={onSelect}
      onToggle={vi.fn()}
    />,
  );
  return { ...view, doc, child, onSelect };
}

describe("outline accessibility", () => {
  it("exposes the outline as a tree with labeled, leveled items", () => {
    const { doc, child } = setupSidebar();
    expect(screen.getByRole("tree", { name: "Структура карты" })).toBeTruthy();
    expect(screen.getByRole("treeitem", { name: "Root idea" }).getAttribute("aria-level")).toBe("1");
    expect(screen.getByRole("treeitem", { name: "First branch" }).getAttribute("aria-level")).toBe("2");
    expect(screen.getByRole("treeitem", { name: "Root idea" }).getAttribute("aria-selected")).toBe("true");
    expect(doc.nodes[child].parent).toBe(doc.root);
  });

  it("supports outline arrow navigation without triggering global shortcuts", () => {
    const { child, onSelect } = setupSidebar();
    fireEvent.keyDown(screen.getByRole("treeitem", { name: "Root idea" }), { key: "ArrowDown" });
    expect(onSelect).toHaveBeenCalledWith(child);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("keeps the rendered sidebar free of axe structural violations", async () => {
    const { container } = setupSidebar();
    const result = await axe.run(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
