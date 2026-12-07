// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { createRef } from "react";
import Canvas, { type CanvasApi } from "./Canvas";
import { addChild, createDoc } from "../lib/tree";
import { computeLayout } from "../lib/layout";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("canvas accessibility", () => {
  it("exposes map nodes as labeled tree items with selection and depth", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () => ({ measureText: (text: string) => ({ width: text.length * 7 }) }) as never,
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const initial = createDoc("Map", "Canvas root");
    const [doc, child] = addChild(initial, initial.root, { text: "Child node" });
    const apiRef = createRef<CanvasApi>();
    const { container } = render(
      <Canvas
        layout={computeLayout(doc)}
        docId={doc.id}
        layoutMode={doc.layout}
        selected={child}
        editing={null}
        draft=""
        matches={null}
        currentMatch={null}
        apiRef={apiRef}
        onSelect={vi.fn()}
        onEdit={vi.fn()}
        onDraft={vi.fn()}
        onCommit={vi.fn()}
        onCancel={vi.fn()}
        onToggle={vi.fn()}
        onAddChild={vi.fn()}
        onMove={vi.fn()}
      />,
    );

    expect(screen.getByRole("tree", { name: "Интеллект-карта" })).toBeTruthy();
    const selected = screen.getByRole("treeitem", { name: "Child node" });
    expect(selected.getAttribute("aria-level")).toBe("2");
    expect(selected.getAttribute("aria-selected")).toBe("true");
    const audit = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(audit.violations.map((violation) => violation.id)).toEqual([]);
  });
});
